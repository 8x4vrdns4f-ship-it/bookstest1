// Real database and Stripe wiring for the partner money jobs.
// Subscriptions live in one Stripe environment (live when configured).
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { createStripeClient, resolveEnv } from "./stripe.ts";
import type { CommissionDeps, PayoutDeps } from "./partner-money.ts";
import type { ReversalEvent } from "./partner-rules.ts";

// deno-lint-ignore no-explicit-any
type Any = any;

/** Every read and write throws on error, so a failure is never read as "nothing there". */
async function check<T>(query: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

/** Reads past the 1,000-row cap of a single response. */
async function all(page: (from: number, to: number) => PromiseLike<{ data: Any[] | null; error: { message: string } | null }>): Promise<Any[]> {
  const rows: Any[] = [];
  for (;;) {
    const batch = await check(page(rows.length, rows.length + 999)) ?? [];
    if (!batch.length) return rows;
    rows.push(...batch);
  }
}

async function stripeAll(list: (startingAfter?: string) => Promise<{ data: Any[]; has_more: boolean }>): Promise<Any[]> {
  const items: Any[] = [];
  for (;;) {
    const page = await list(items.at(-1)?.id);
    items.push(...page.data);
    if (!page.has_more || !page.data.length) return items;
  }
}

export function partnerMoneyDeps(): { commissions: CommissionDeps; payouts: PayoutDeps } {
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const env = resolveEnv(undefined);
  const stripe: Any = createStripeClient(env);
  const intervals = new Map<string, "month" | "year" | null>();
  const now = () => Date.now();

  const commissions: CommissionDeps = {
    env,
    now,
    stripe: {
      listPaidInvoices: (since) => stripeAll((starting_after) =>
        stripe.invoices.list({ status: "paid", created: { gte: since }, limit: 100, starting_after })),
      listLines: (invoice) => stripeAll((starting_after) => stripe.invoices.listLineItems(invoice, { limit: 100, starting_after })),
      priceInterval: async (id) => {
        if (!intervals.has(id)) {
          const price = await stripe.prices.retrieve(id);
          const interval = price.recurring?.interval;
          intervals.set(id, interval === "month" || interval === "year" ? interval : null);
        }
        return intervals.get(id)!;
      },
      invoicePayments: async (invoice) => {
        const list = await stripe.invoicePayments.list({ invoice, status: "paid", limit: 100 });
        const idOf = (v: Any) => (typeof v === "string" ? v : v?.id) ?? null;
        return list.data
          .map((p: Any) => ({ paymentIntent: idOf(p.payment?.payment_intent), charge: idOf(p.payment?.charge) }))
          .filter((p: Any) => p.paymentIntent || p.charge);
      },
      reversalEvents: async (invoice, payments) => {
        const events: ReversalEvent[] = [];
        const add = (kind: ReversalEvent["kind"], items: Any[]) =>
          events.push(...items.map((x) => ({ kind, at: Number(x.created) * 1000, status: x.status })));
        for (const p of payments) {
          const by = p.paymentIntent ? { payment_intent: p.paymentIntent } : { charge: p.charge };
          add("refund", (await stripe.refunds.list({ ...by, limit: 100 })).data);
          // A dispute counts whatever its status.
          add("dispute", (await stripe.disputes.list({ ...by, limit: 100 })).data.map((x: Any) => ({ created: x.created })));
        }
        const notes = (await stripe.creditNotes.list({ invoice, limit: 100 })).data;
        add("credit_note", notes.filter((n: Any) => n.type !== "pre_payment"));
        return events;
      },
    },
    db: {
      hasReferrals: async () => (await check(admin.from("partner_referrals").select("id").limit(1)))!.length > 0,
      referralByUser: async (userId) => {
        const r = await check(admin.from("partner_referrals")
          .select("id, partner_id, stripe_customer_id").eq("referred_user_id", userId).maybeSingle()) as Any;
        return r ? { id: r.id, partnerId: r.partner_id, stripeCustomerId: r.stripe_customer_id } : null;
      },
      partner: async (id) => {
        const p = await check(admin.from("partners").select("user_id, status").eq("id", id).maybeSingle()) as Any;
        if (!p) return null;
        const { data } = await admin.auth.admin.getUserById(p.user_id);
        const subs = await check(admin.from("subscriptions").select("stripe_customer_id").eq("user_id", p.user_id)) as Any[];
        return {
          status: p.status,
          email: data.user?.email ?? null,
          stripeCustomerIds: subs.map((s) => s.stripe_customer_id).filter(Boolean),
        };
      },
      hasCommission: async (invoice) =>
        !!await check(admin.from("partner_commissions").select("id").eq("stripe_invoice_id", invoice).maybeSingle()),
      commissionsForReferral: async (referral) => {
        const rows = await check(admin.from("partner_commissions")
          .select("month_key, billing_interval, months, amount_minor, status").eq("referral_id", referral)) as Any[];
        return rows.map((r) => ({
          monthKey: r.month_key, interval: r.billing_interval, months: r.months, amountMinor: r.amount_minor, status: r.status,
        }));
      },
      insertCommission: async (c) => {
        await check(admin.from("partner_commissions").upsert({
          partner_id: c.partnerId, referral_id: c.referralId, referred_user_id: c.referredUserId,
          stripe_invoice_id: c.invoiceId, environment: c.environment, month_key: c.monthKey, billing_interval: c.interval,
          months: c.months, base_minor: c.baseMinor, amount_minor: c.amountMinor, status: c.status,
          paid_at: new Date(c.paidAt).toISOString(), clears_at: new Date(c.clearsAt).toISOString(),
          reversed_reason: c.reversedReason, reversed_at: c.reversedReason ? new Date().toISOString() : null,
        }, { onConflict: "stripe_invoice_id", ignoreDuplicates: true }));
      },
      setReferralCustomer: async (id, customer) => {
        await check(admin.from("partner_referrals").update({ stripe_customer_id: customer }).eq("id", id));
      },
      pendingCommissions: async () => {
        const rows = await all((from, to) => admin.from("partner_commissions")
          .select("id, stripe_invoice_id, clears_at").eq("status", "pending").eq("environment", env)
          .order("clears_at").order("id").range(from, to));
        return rows.map((r) => ({ id: r.id, invoiceId: r.stripe_invoice_id, clearsAt: new Date(r.clears_at).getTime() }));
      },
      markReversed: async (id, reason) => {
        await check(admin.from("partner_commissions")
          .update({ status: "reversed", reversed_reason: reason, reversed_at: new Date().toISOString() })
          .eq("id", id).eq("status", "pending"));
      },
      markCleared: async (id) => {
        await check(admin.from("partner_commissions").update({ status: "cleared" }).eq("id", id).eq("status", "pending"));
      },
    },
  };

  const payouts: PayoutDeps = {
    env,
    now,
    stripe: {
      transfersActive: async (id) => (await stripe.accounts.retrieve(id)).capabilities?.transfers === "active",
      createTransfer: (params, idempotencyKey) => stripe.transfers.create(params, { idempotencyKey }),
      findTransfer: async (group) => (await stripe.transfers.list({ transfer_group: group, limit: 1 })).data[0] ?? null,
    },
    db: {
      payablePartners: async () => {
        const rows = await all((from, to) => admin.from("partner_commissions")
          .select("id, partner_id, amount_minor, partners!inner(user_id, kind, status)")
          .eq("status", "cleared").eq("environment", env).is("payout_id", null).order("id").range(from, to));
        const totals = new Map<string, Any>();
        for (const r of rows) {
          const t = totals.get(r.partner_id) ?? {
            partnerId: r.partner_id, userId: r.partners.user_id, kind: r.partners.kind, status: r.partners.status, totalMinor: 0,
          };
          t.totalMinor += r.amount_minor;
          totals.set(r.partner_id, t);
        }
        return [...totals.values()];
      },
      destination: async (p) => {
        if (p.kind === "creator") {
          const own = await check(admin.from("partners")
            .select("stripe_account_id, stripe_account_env").eq("id", p.partnerId).maybeSingle()) as Any;
          if (own?.stripe_account_id && own.stripe_account_env === env) return own.stripe_account_id;
        }
        // Businesses (and creators who became one) use their existing payments account.
        const row = await check(admin.from("connect_accounts")
          .select("stripe_account_id").eq("user_id", p.userId).eq("environment", env).maybeSingle()) as Any;
        return row?.stripe_account_id ?? null;
      },
      reserve: async (partnerId, period, minimum) => {
        const rows = await check(admin.rpc("reserve_partner_payout", {
          _partner_id: partnerId, _period: period, _env: env, _min_minor: minimum,
        })) as Any[];
        return rows?.[0] ? { id: rows[0].payout_id, amountMinor: rows[0].total_minor } : null;
      },
      setDestination: async (id, account) => {
        await check(admin.from("partner_payouts").update({ stripe_destination: account }).eq("id", id));
      },
      markPaid: async (id, transfer) => {
        await check(admin.rpc("finish_partner_payout", { _payout_id: id, _transfer_id: transfer }));
      },
      markFailed: async (id, reason) => {
        await check(admin.rpc("fail_partner_payout", { _payout_id: id, _error: reason }));
      },
      processingPayouts: async () => {
        const rows = await all((from, to) => admin.from("partner_payouts")
          .select("id, partner_id, period, created_at").eq("status", "processing").eq("environment", env)
          .order("created_at").order("id").range(from, to));
        return rows.map((r) => ({ id: r.id, partnerId: r.partner_id, period: r.period, createdAt: new Date(r.created_at).getTime() }));
      },
    },
  };

  return { commissions, payouts };
}
