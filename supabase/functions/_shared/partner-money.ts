// The partner money jobs: record commission from paid subscription invoices,
// reverse or clear it, and pay partners. Logic only, over injected deps, so it
// is tested with sample data (src/test/partnerMoney.test.ts) and never touches
// real Stripe there. Amounts in pence.
import { PARTNER_CONFIG } from "./partner-config.ts";
import {
  type BillingInterval, clearsAt, commissionFor, type CommissionRecord, definitelyNotSent, monthKeyFor,
  normaliseEmail, payoutKey, planPayment, type ReversalEvent, reversalReason,
} from "./partner-rules.ts";

/** How far back the daily job looks for paid invoices. */
export const SCAN_DAYS = 100;
/** A payout still "processing" after this long is looked up in Stripe. */
const STUCK_AFTER_MS = 15 * 60 * 1000;

export type InvoicePayment = { paymentIntent?: string | null; charge?: string | null };

export type NewCommission = CommissionRecord & {
  partnerId: string;
  referralId: string;
  referredUserId: string;
  invoiceId: string;
  environment: string;
  baseMinor: number;
  paidAt: number;
  clearsAt: number;
  reversedReason: string | null;
};

export interface CommissionDeps {
  env: string;
  now(): number;
  stripe: {
    /** Every paid invoice created since the given time (seconds). */
    // deno-lint-ignore no-explicit-any
    listPaidInvoices(sinceSeconds: number): Promise<any[]>;
    // deno-lint-ignore no-explicit-any
    listLines(invoiceId: string): Promise<any[]>;
    priceInterval(priceId: string): Promise<BillingInterval | null>;
    invoicePayments(invoiceId: string): Promise<InvoicePayment[]>;
    reversalEvents(invoiceId: string, payments: InvoicePayment[]): Promise<ReversalEvent[]>;
  };
  db: {
    hasReferrals(): Promise<boolean>;
    referralByUser(userId: string): Promise<{ id: string; partnerId: string; stripeCustomerId: string | null } | null>;
    partner(partnerId: string): Promise<{ status: string; email: string | null; stripeCustomerIds: string[] } | null>;
    hasCommission(invoiceId: string): Promise<boolean>;
    commissionsForReferral(referralId: string): Promise<CommissionRecord[]>;
    /** Must do nothing if the invoice is already recorded. */
    insertCommission(row: NewCommission): Promise<void>;
    setReferralCustomer(referralId: string, customerId: string): Promise<void>;
    pendingCommissions(): Promise<Array<{ id: string; invoiceId: string; clearsAt: number }>>;
    /** Both only change a commission that is still pending. */
    markReversed(id: string, reason: string): Promise<void>;
    markCleared(id: string): Promise<void>;
  };
}

export async function recordCommissions(d: CommissionDeps): Promise<{ recorded: number; errors: number }> {
  let recorded = 0;
  let errors = 0;
  if (!await d.db.hasReferrals()) return { recorded, errors };

  const since = Math.floor(d.now() / 1000) - SCAN_DAYS * 86400;
  // Oldest first, so the paid months are counted in order.
  const invoices = (await d.stripe.listPaidInvoices(since))
    .sort((a, b) => Number(a.status_transitions?.paid_at ?? 0) - Number(b.status_transitions?.paid_at ?? 0));
  // After a failure, later invoices of that business wait for the next run.
  const blocked = new Set<string>();

  for (const invoice of invoices) {
    const subscription = invoice.parent?.type === "subscription_details" ? invoice.parent.subscription_details : null;
    const userId = subscription?.metadata?.user_id as string | undefined;
    const paidAtSeconds = Number(invoice.status_transitions?.paid_at ?? 0);
    if (!userId || blocked.has(userId) || !paidAtSeconds) continue;
    if (String(invoice.currency).toLowerCase() !== "gbp" || !(Number(invoice.amount_paid) > 0)) continue;

    try {
      const referral = await d.db.referralByUser(userId);
      if (!referral || await d.db.hasCommission(invoice.id)) continue;
      const partner = await d.db.partner(referral.partnerId);
      if (!partner || partner.status !== "accepted") continue;

      const customer = typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
      const partnerEmail = normaliseEmail(partner.email);
      if (partner.stripeCustomerIds.includes(customer) || (partnerEmail && partnerEmail === normaliseEmail(invoice.customer_email))) continue;

      const plan = planPayment(Number(invoice.amount_paid), await d.stripe.listLines(invoice.id));
      if (!plan) continue;
      const interval = await d.stripe.priceInterval(plan.priceId);
      if (!interval) continue;
      const monthKey = monthKeyFor(plan.periodEnd);
      const due = commissionFor({
        interval, planPaidMinor: plan.planPaidMinor, monthKey,
        records: await d.db.commissionsForReferral(referral.id),
      });
      if (!due) continue;

      // Nothing collected through Stripe (e.g. marked paid by hand) earns nothing.
      const payments = await d.stripe.invoicePayments(invoice.id);
      if (!payments.length) continue;
      const paidAt = paidAtSeconds * 1000;
      const reason = reversalReason(await d.stripe.reversalEvents(invoice.id, payments), clearsAt(paidAt));

      await d.db.insertCommission({
        partnerId: referral.partnerId, referralId: referral.id, referredUserId: userId, invoiceId: invoice.id,
        environment: d.env, baseMinor: plan.planPaidMinor, amountMinor: due.amountMinor, months: due.months,
        interval, monthKey, paidAt, clearsAt: clearsAt(paidAt),
        status: reason ? "reversed" : "pending", reversedReason: reason,
      });
      if (!referral.stripeCustomerId && customer) await d.db.setReferralCustomer(referral.id, customer);
      recorded++;
    } catch (e) {
      errors++;
      blocked.add(userId);
      console.error("commission failed", invoice.id, e instanceof Error ? e.message : String(e));
    }
  }
  return { recorded, errors };
}

/** Reverses refunded or disputed commissions and clears the ones that have waited long enough. */
export async function checkPendingCommissions(d: CommissionDeps): Promise<{ reversed: number; cleared: number; errors: number }> {
  const result = { reversed: 0, cleared: 0, errors: 0 };
  for (const c of await d.db.pendingCommissions()) {
    try {
      const payments = await d.stripe.invoicePayments(c.invoiceId);
      // Without the payment we cannot check for refunds, so keep waiting.
      if (!payments.length) continue;
      const reason = reversalReason(await d.stripe.reversalEvents(c.invoiceId, payments), c.clearsAt);
      if (reason) {
        await d.db.markReversed(c.id, reason);
        result.reversed++;
      } else if (d.now() >= c.clearsAt) {
        await d.db.markCleared(c.id);
        result.cleared++;
      }
    } catch (e) {
      // Never clear money we could not check.
      result.errors++;
      console.error("refund check failed", c.invoiceId, e instanceof Error ? e.message : String(e));
    }
  }
  return result;
}

export type PayablePartner = { partnerId: string; userId: string; kind: string; status: string; totalMinor: number };

export interface PayoutDeps {
  env: string;
  now(): number;
  stripe: {
    transfersActive(accountId: string): Promise<boolean>;
    createTransfer(
      params: { amount: number; currency: "gbp"; destination: string; transfer_group: string; metadata: Record<string, string> },
      idempotencyKey: string,
    ): Promise<{ id: string }>;
    findTransfer(transferGroup: string): Promise<{ id: string } | null>;
  };
  db: {
    /** Cleared, unpaid totals per partner. */
    payablePartners(): Promise<PayablePartner[]>;
    destination(partner: PayablePartner): Promise<string | null>;
    /** Atomically creates this month's payout and attaches the commissions; null if already done or too small. */
    reserve(partnerId: string, period: string, minimumMinor: number): Promise<{ id: string; amountMinor: number } | null>;
    setDestination(payoutId: string, accountId: string): Promise<void>;
    markPaid(payoutId: string, transferId: string): Promise<void>;
    /** Records why, and frees the commissions for next month. */
    markFailed(payoutId: string, reason: string): Promise<void>;
    processingPayouts(): Promise<Array<{ id: string; partnerId: string; period: string; createdAt: number }>>;
  };
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 300);

/** Settles payouts whose result was never recorded, by asking Stripe. */
export async function reconcilePayouts(d: PayoutDeps): Promise<void> {
  for (const p of await d.db.processingPayouts()) {
    if (d.now() - p.createdAt < STUCK_AFTER_MS) continue;
    try {
      const found = await d.stripe.findTransfer(payoutKey(p.partnerId, p.period));
      if (found) await d.db.markPaid(p.id, found.id);
      else await d.db.markFailed(p.id, "No transfer was made.");
    } catch (e) {
      console.error("payout lookup failed", p.id, message(e));
    }
  }
}

export async function runPayouts(d: PayoutDeps, period: string): Promise<{ paid: number; failed: number; unknown: number }> {
  const result = { paid: 0, failed: 0, unknown: 0 };
  for (const partner of await d.db.payablePartners()) {
    // A deleted partner's unpaid commission is not paid; small amounts carry over.
    if (partner.status !== "accepted" || partner.totalMinor < PARTNER_CONFIG.minPayoutMinor) continue;
    try {
      const payout = await d.db.reserve(partner.partnerId, period, PARTNER_CONFIG.minPayoutMinor);
      if (!payout) continue;

      let destination: string | null = null;
      try {
        destination = await d.db.destination(partner);
        const problem = !destination
          ? "Stripe account not connected yet."
          : !await d.stripe.transfersActive(destination) ? "Stripe setup is not finished." : null;
        if (problem) {
          await d.db.markFailed(payout.id, problem);
          result.failed++;
          continue;
        }
        await d.db.setDestination(payout.id, destination!);
      } catch (e) {
        // Nothing has been sent yet.
        await d.db.markFailed(payout.id, message(e));
        result.failed++;
        continue;
      }

      const group = payoutKey(partner.partnerId, period);
      let transfer: { id: string } | null = null;
      try {
        transfer = await d.stripe.createTransfer({
          amount: payout.amountMinor, currency: "gbp", destination: destination!, transfer_group: group,
          metadata: { booksuite_partner_id: partner.partnerId, booksuite_payout_id: payout.id },
        }, group);
      } catch (e) {
        if (definitelyNotSent(e)) {
          await d.db.markFailed(payout.id, message(e));
          result.failed++;
          continue;
        }
        // It may have gone through: look before releasing anything.
        console.error("transfer result unclear", payout.id, message(e));
        transfer = await d.stripe.findTransfer(group);
      }
      if (transfer) {
        await d.db.markPaid(payout.id, transfer.id);
        result.paid++;
      } else {
        result.unknown++;
      }
    } catch (e) {
      // Left "processing"; the next run looks it up.
      result.unknown++;
      console.error("payout failed", partner.partnerId, message(e));
    }
  }
  return result;
}
