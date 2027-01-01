import { describe, it, expect, beforeEach } from "vitest";
import {
  canDoAction, clearsAt, commissionFor, type CommissionRecord, monthsUsed, nextPayoutDate,
  payoutPeriod, planPayment, reversalReason,
} from "../../supabase/functions/_shared/partner-rules";
import {
  checkPendingCommissions, type CommissionDeps, type NewCommission, type PayoutDeps, reconcilePayouts,
  recordCommissions, runPayouts,
} from "../../supabase/functions/_shared/partner-money";
import { PLAN_PRICES } from "../../supabase/functions/_shared/plan-prices";

const DAY = 24 * 60 * 60 * 1000;
const at = (iso: string) => Date.parse(iso);

const monthly = (planPaidMinor: number, monthKey: string, records: CommissionRecord[] = []) =>
  commissionFor({ interval: "month", planPaidMinor, monthKey, records });
const annual = (planPaidMinor: number, records: CommissionRecord[] = []) =>
  commissionFor({ interval: "year", planPaidMinor, monthKey: "2028-01", records });
const row = (monthKey: string, amountMinor = 1000, extra: Partial<CommissionRecord> = {}): CommissionRecord =>
  ({ monthKey, interval: "month", months: 1, amountMinor, status: "pending", ...extra });
const months = (n: number) => Array.from({ length: n }, (_, i) => row(`2027-0${i + 1}`));

describe("commission maths", () => {
  it("is 40% of each plan price, capped at £40 a month", () => {
    const due = Object.fromEntries(Object.entries(PLAN_PRICES).map(([key, p]) => [key, (p.billing === "monthly"
      ? monthly(p.amountMinor, "2027-01") : annual(p.amountMinor))?.amountMinor]));
    expect(due).toEqual({
      silver_monthly: 1000, gold_monthly: 2360, platinum_monthly: 4000,
      // Annual: 40% × amount × 6/12, at most £240.
      silver_yearly: 5000, gold_yearly: 11800, platinum_yearly: 24000,
    });
  });

  it("stops after 6 paid months", () => {
    expect(monthly(5900, "2027-06", months(5))?.amountMinor).toBe(2360);
    expect(monthly(5900, "2027-07", months(6))).toBeNull();
  });

  it("shares the month's £40 cap on a mid-month upgrade, without using a month", () => {
    expect(monthly(17400, "2027-06", [...months(5), row("2027-06", 2360)])?.amountMinor).toBe(1640);
    expect(monthly(5000, "2027-01", [row("2027-01", 4000)])).toBeNull();
    expect(monthsUsed([row("2027-01"), row("2027-01")])).toBe(1);
  });

  it("does not use up a month that was refunded", () => {
    const records = [...months(5), row("2027-06", 1000, { status: "reversed" })];
    expect(monthsUsed(records)).toBe(5);
    expect(monthly(2500, "2027-07", records)?.amountMinor).toBe(1000);
  });

  it("pays an annual plan once", () => {
    const first = row("2028-01", 5000, { interval: "year", months: 6 });
    expect(annual(25000, [first])).toBeNull();
    expect(monthly(2500, "2027-02", [first])).toBeNull();
  });

  it("switching monthly to annual pays only the remaining months", () => {
    expect(annual(59000, months(2))).toEqual({ amountMinor: Math.round(59000 * 0.4 * 4 / 12), months: 4 });
    expect(annual(199000, months(2))).toEqual({ amountMinor: 16000, months: 4 });
    expect(annual(59000, months(6))).toBeNull();
  });

  it("earns nothing during the trial", () => {
    expect(planPayment(0, [planLine(0)])).toBeNull();
    expect(monthly(0, "2027-01")).toBeNull();
  });
});

const END = at("2027-02-10T00:00:00Z") / 1000;
const planLine = (amount: number, extra: Record<string, unknown> = {}) => ({
  amount, period: { end: END }, pricing: { price_details: { price: "price_gold" } },
  parent: { type: "subscription_item_details", subscription_item_details: {} }, ...extra,
});
const bookingCostLine = (amount: number) => ({
  amount, period: { end: END }, metadata: { booksuite_ledger: "1" },
  parent: { type: "invoice_item_details", invoice_item_details: { subscription: null } },
});

describe("what counts as paid for the plan", () => {
  it("is the amount after discounts", () => {
    const line = planLine(5900, { discount_amounts: [{ amount: 2950 }] });
    expect(planPayment(2950, [line])?.planPaidMinor).toBe(2950);
  });
  it("leaves out booking-cost charges", () => {
    expect(planPayment(6400, [planLine(5900), bookingCostLine(500)])?.planPaidMinor).toBe(5900);
    expect(planPayment(500, [bookingCostLine(500)])).toBeNull();
  });
  it("is never more than was actually paid", () => {
    expect(planPayment(1500, [planLine(5900), bookingCostLine(500)])?.planPaidMinor).toBe(1000);
  });
  it("counts both sides of a plan change", () => {
    const credit = planLine(-1000, { parent: { type: "invoice_item_details", invoice_item_details: { subscription: "sub_1" } } });
    expect(planPayment(8950, [planLine(9950), credit])?.planPaidMinor).toBe(8950);
  });
});

describe("30-day waiting period", () => {
  const paidAt = at("2027-01-01T10:00:00Z");
  it("reverses a refund or dispute made in time", () => {
    expect(reversalReason([{ kind: "refund", at: paidAt + 29 * DAY }], clearsAt(paidAt))).toBe("Payment refunded");
    expect(reversalReason([{ kind: "dispute", at: paidAt + DAY }], clearsAt(paidAt))).toBe("Payment disputed");
  });
  it("ignores later ones and refunds that failed", () => {
    expect(reversalReason([{ kind: "refund", at: paidAt + 31 * DAY }], clearsAt(paidAt))).toBeNull();
    expect(reversalReason([{ kind: "refund", at: paidAt + DAY, status: "failed" }], clearsAt(paidAt))).toBeNull();
  });
});

// ---------- the daily job, on sample data only ----------

type World = {
  now: number; invoices: any[]; rows: Array<NewCommission & { id: string }>;
  refunds: Record<string, number>; lookupFails: boolean;
  partner: { status: string; email: string; stripeCustomerIds: string[] };
};
let w: World;

const invoice = (n: number, paidAt: string, amount = 5900, extra: Record<string, unknown> = {}) => ({
  id: `in_${n}`, currency: "gbp", amount_paid: amount, customer: "cus_shop", customer_email: "owner@shop.com",
  parent: { type: "subscription_details", subscription_details: { metadata: { user_id: "shop" } } },
  status_transitions: { paid_at: at(paidAt) / 1000 },
  // Stripe ends a monthly period on the same day of the next month.
  lines: [planLine(amount, { period: { end: new Date(paidAt).setUTCMonth(new Date(paidAt).getUTCMonth() + 1) / 1000 } })],
  ...extra,
});

const commissionDeps = (): CommissionDeps => ({
  env: "sandbox",
  now: () => w.now,
  stripe: {
    listPaidInvoices: async () => [...w.invoices],
    listLines: async (id) => w.invoices.find((i) => i.id === id).lines,
    priceInterval: async () => "month",
    invoicePayments: async (id) => [{ paymentIntent: `pi_${id}` }],
    reversalEvents: async (id) => {
      if (w.lookupFails) throw new Error("Stripe down");
      return w.refunds[id] ? [{ kind: "refund", at: w.refunds[id] }] : [];
    },
  },
  db: {
    hasReferrals: async () => true,
    referralByUser: async (u) => (u === "shop" ? { id: "ref", partnerId: "partner", stripeCustomerId: null } : null),
    partner: async () => w.partner,
    hasCommission: async (id) => w.rows.some((r) => r.invoiceId === id),
    commissionsForReferral: async () => w.rows,
    insertCommission: async (c) => { w.rows.push({ ...c, id: c.invoiceId }); },
    setReferralCustomer: async () => {},
    pendingCommissions: async () => w.rows.filter((r) => r.status === "pending"),
    markReversed: async (id) => { w.rows.find((r) => r.id === id)!.status = "reversed"; },
    markCleared: async (id) => { w.rows.find((r) => r.id === id)!.status = "cleared"; },
  },
});

beforeEach(() => {
  w = {
    now: at("2027-01-05T00:00:00Z"), invoices: [invoice(1, "2027-01-02T00:00:00Z")], rows: [], refunds: {}, lookupFails: false,
    partner: { status: "accepted", email: "partner@else.com", stripeCustomerIds: ["cus_partner"] },
  };
});

describe("daily commission job", () => {
  it("records an invoice once, however often it runs", async () => {
    await recordCommissions(commissionDeps());
    await recordCommissions(commissionDeps());
    expect(w.rows.map((r) => [r.amountMinor, r.status, r.monthKey]))
      .toEqual([[2360, "pending", "2027-02"]]);
  });

  it("only pays the first 6 of 8 paid months", async () => {
    w.invoices = Array.from({ length: 8 }, (_, i) => invoice(i, `2027-0${i + 1}-02T00:00:00Z`));
    await recordCommissions(commissionDeps());
    expect(w.rows.map((r) => r.invoiceId)).toEqual(["in_0", "in_1", "in_2", "in_3", "in_4", "in_5"]);
  });

  it("never pays the partner on their own Stripe customer or email", async () => {
    w.invoices = [
      invoice(1, "2027-01-02T00:00:00Z", 5900, { customer: "cus_partner" }),
      invoice(2, "2027-01-02T00:00:00Z", 5900, { customer_email: "Partner+x@else.com" }),
    ];
    await recordCommissions(commissionDeps());
    expect(w.rows).toEqual([]);
  });

  it("pays nothing for a deleted partner", async () => {
    w.partner.status = "closed";
    await recordCommissions(commissionDeps());
    expect(w.rows).toEqual([]);
  });

  it("stays pending for 30 days, then clears", async () => {
    await recordCommissions(commissionDeps());
    w.now = at("2027-01-31T00:00:00Z");
    await checkPendingCommissions(commissionDeps());
    expect(w.rows[0].status).toBe("pending");
    w.now = at("2027-02-01T01:00:00Z");
    await checkPendingCommissions(commissionDeps());
    expect(w.rows[0].status).toBe("cleared");
  });

  it("reverses a payment refunded while pending", async () => {
    await recordCommissions(commissionDeps());
    w.refunds.in_1 = at("2027-01-20T00:00:00Z");
    await checkPendingCommissions(commissionDeps());
    expect(w.rows[0].status).toBe("reversed");
  });

  it("does not clear money it could not check for refunds", async () => {
    await recordCommissions(commissionDeps());
    w.now = at("2027-03-01T00:00:00Z");
    w.lookupFails = true;
    await checkPendingCommissions(commissionDeps());
    expect(w.rows[0].status).toBe("pending");
  });
});

// ---------- monthly payouts, with a pretend Stripe ----------

type Payout = { id: string; partnerId: string; period: string; amountMinor: number; status: string; error?: string; createdAt: number };
type Bank = {
  cleared: Record<string, number>; payouts: Payout[]; sent: Array<{ amount: number; destination: string; key: string }>;
  destination: string | null; transferError: unknown; lostReply: boolean; status: string;
};
let b: Bank;

const payoutDeps = (): PayoutDeps => ({
  env: "sandbox",
  now: () => at("2027-03-01T09:30:00Z"),
  stripe: {
    transfersActive: async () => true,
    createTransfer: async (p, key) => {
      if (b.transferError) throw b.transferError;
      b.sent.push({ amount: p.amount, destination: p.destination, key });
      if (b.lostReply) throw new Error("connection reset");
      return { id: "tr_1" };
    },
    findTransfer: async (group) => (b.sent.some((s) => s.key === group) ? { id: "tr_1" } : null),
  },
  db: {
    payablePartners: async () => Object.entries(b.cleared).filter(([, total]) => total > 0)
      .map(([partnerId, totalMinor]) => ({ partnerId, userId: `u-${partnerId}`, kind: "creator", status: b.status, totalMinor })),
    destination: async () => b.destination,
    reserve: async (partnerId, period) => {
      if (b.payouts.some((p) => p.partnerId === partnerId && p.period === period)) return null;
      const p = { id: `${partnerId}-${period}`, partnerId, period, amountMinor: b.cleared[partnerId], status: "processing", createdAt: at("2027-03-01T09:00:00Z") };
      b.payouts.push(p);
      b.cleared[partnerId] = 0;
      return p;
    },
    setDestination: async () => {},
    markPaid: async (id) => { b.payouts.find((p) => p.id === id)!.status = "paid"; },
    markFailed: async (id, reason) => {
      const p = b.payouts.find((x) => x.id === id)!;
      Object.assign(p, { status: "failed", error: reason });
      b.cleared[p.partnerId] += p.amountMinor;
    },
    processingPayouts: async () => b.payouts.filter((p) => p.status === "processing"),
  },
});

beforeEach(() => {
  b = { cleared: { a: 5360 }, payouts: [], sent: [], destination: "acct_a", transferError: null, lostReply: false, status: "accepted" };
});

describe("monthly payouts", () => {
  it("sends one transfer per partner per month", async () => {
    await runPayouts(payoutDeps(), "2027-03");
    b.cleared.a = 3000;
    await runPayouts(payoutDeps(), "2027-03");
    expect(b.sent).toEqual([{ amount: 5360, destination: "acct_a", key: "partner-payout-a-2027-03" }]);
  });

  it("carries over less than £20", async () => {
    b.cleared.a = 1999;
    await runPayouts(payoutDeps(), "2027-03");
    expect([b.sent.length, b.cleared.a]).toEqual([0, 1999]);
    b.cleared.a += 1;
    await runPayouts(payoutDeps(), "2027-04");
    expect(b.sent[0].amount).toBe(2000);
  });

  it("records why a transfer failed and retries next month", async () => {
    b.transferError = Object.assign(new Error("Insufficient funds in your Stripe account"), { statusCode: 400 });
    await runPayouts(payoutDeps(), "2027-03");
    expect(b.payouts[0]).toMatchObject({ status: "failed", error: "Insufficient funds in your Stripe account" });
    b.transferError = null;
    await runPayouts(payoutDeps(), "2027-04");
    expect(b.sent.map((s) => s.amount)).toEqual([5360]);
  });

  it("records a partner who hasn't connected Stripe and keeps their money", async () => {
    b.destination = null;
    await runPayouts(payoutDeps(), "2027-03");
    expect([b.payouts[0].status, b.cleared.a, b.sent.length]).toEqual(["failed", 5360, 0]);
  });

  it("looks a transfer up before releasing it when the reply is lost", async () => {
    b.lostReply = true;
    await runPayouts(payoutDeps(), "2027-03");
    expect([b.payouts[0].status, b.cleared.a]).toEqual(["paid", 0]);
  });

  it("settles a payout left unfinished", async () => {
    b.payouts.push({ id: "x", partnerId: "a", period: "2027-02", amountMinor: 5000, status: "processing", createdAt: at("2027-02-01T09:00:00Z") });
    await reconcilePayouts(payoutDeps());
    expect(b.payouts[0].status).toBe("failed");
  });

  it("does not pay a deleted partner", async () => {
    b.status = "closed";
    await runPayouts(payoutDeps(), "2027-03");
    expect(b.sent).toEqual([]);
  });

  it("runs on the 1st at 09:00 UK, in winter and summer", () => {
    expect(payoutPeriod(new Date("2027-01-01T09:00:00Z"))).toBe("2027-01");
    expect(payoutPeriod(new Date("2027-01-01T08:00:00Z"))).toBeNull();
    expect(payoutPeriod(new Date("2027-07-01T08:00:00Z"))).toBe("2027-07");
    expect(payoutPeriod(new Date("2027-07-01T09:00:00Z"))).toBeNull();
    expect(payoutPeriod(new Date("2027-07-02T08:00:00Z"))).toBeNull();
    expect(nextPayoutDate(new Date("2027-01-01T15:00:00Z"))).toBe("2027-02-01");
    expect(nextPayoutDate(new Date("2027-12-20T00:00:00Z"))).toBe("2028-01-01");
  });
});

describe("partner managers", () => {
  it("never see commission or payout money", () => {
    expect(canDoAction("view_money", { isAdmin: false, isManager: true })).toBe(false);
    expect(canDoAction("view_money", { isAdmin: true, isManager: false })).toBe(true);
  });
});
