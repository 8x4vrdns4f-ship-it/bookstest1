import { describe, it, expect } from "vitest";
import {
  addMonths, applyGiftCredit, canRefundGift, type CreditDeps, fulfilGift, type FulfilDeps, giftCreditMinor, giftStatus,
  type NewGift, packPriceMinor, type PaidSession, redeemRoute, subscribeDuringGift,
} from "../../supabase/functions/_shared/gift-packs";

const DAY = 86400_000;
const now = Date.UTC(2027, 0, 10);
const bought = { stripe_checkout_session_id: "cs_1", created_at: new Date(now).toISOString() };

describe("pack prices", () => {
  it("is the monthly price, with 10% off 3 months and 15% off 6", () => {
    const prices = (["silver", "gold", "platinum"] as const).map((t) => [1, 3, 6].map((m) => packPriceMinor(t, m)));
    expect(prices).toEqual([[2500, 6750, 12750], [5900, 15930, 30090], [19900, 53730, 101490]]);
  });
});

describe("expiry and refunds", () => {
  const expires = addMonths(new Date(now), 12).toISOString();
  it("expires 12 months after purchase if unused", () => {
    expect(expires).toBe("2028-01-10T00:00:00.000Z");
    expect(giftStatus({ ...bought, expires_at: expires }, Date.parse(expires) - 1)).toBe("Active");
    expect(giftStatus({ ...bought, expires_at: expires }, Date.parse(expires))).toBe("Expired");
    expect(giftStatus({ ...bought, expires_at: expires, redeemed_at: expires }, now + 500 * DAY)).toBe("Used");
  });
  it("refunds only unused bought codes within 14 days", () => {
    expect(canRefundGift(bought, now + 14 * DAY)).toBe(true);
    expect(canRefundGift(bought, now + 15 * DAY)).toBe(false);
    expect(canRefundGift({ ...bought, redeemed_at: bought.created_at }, now)).toBe(false);
    expect(canRefundGift({ created_at: bought.created_at }, now)).toBe(false);
  });
});

describe("redeeming", () => {
  const base = { demo: false, giftRunning: false, subscriptionStatus: null };
  it("gives a new or lapsed account the months, and a paying one credit", () => {
    expect(redeemRoute(base)).toBe("access");
    expect(redeemRoute({ ...base, subscriptionStatus: "canceled" })).toBe("access");
    expect(redeemRoute({ ...base, subscriptionStatus: "active" })).toBe("credit");
  });
  it("never stacks on a free trial, a running gift or a demo", () => {
    expect(redeemRoute({ ...base, subscriptionStatus: "trialing" })).toBe("trial");
    expect(redeemRoute({ ...base, subscriptionStatus: "active", giftRunning: true })).toBe("running");
    expect(redeemRoute({ ...base, demo: true })).toBe("demo");
  });
  it("credits the gift tier's monthly price for each month", () => {
    expect(giftCreditMinor("silver", 3)).toBe(7500);
    expect(giftCreditMinor("gold", 6)).toBe(35400);
  });
  it("adds that credit only once, even after a lost reply", async () => {
    const credits: string[] = [];
    let released = 0;
    let loseReply = true;
    const deps: CreditDeps = {
      findCredit: async () => credits[0] ?? null,
      createCredit: async () => {
        credits.push("cbtxn_1");
        if (loseReply) { loseReply = false; throw new Error("connection reset"); }
        return "cbtxn_1";
      },
      saveCredit: async () => {},
      release: async () => { released++; },
      definitelyNotSent: (e) => !!(e as { statusCode?: number }).statusCode,
    };
    const input = { codeId: "g", customerId: "cus", amountMinor: 7500 };
    await expect(applyGiftCredit(deps, input)).rejects.toThrow();
    await applyGiftCredit(deps, input);
    expect([credits.length, released]).toEqual([1, 0]);
  });
});

describe("subscribing while bought months are running", () => {
  const giftEndsAt = now + 90 * DAY;
  it("starts billing the same plan when the gift ends", () => {
    expect(subscribeDuringGift({ giftTier: "silver", giftEndsAt, chosenTier: "silver", now }))
      .toEqual({ refuse: false, trialEnd: giftEndsAt / 1000 });
  });
  it("never gives a different plan for free", () => {
    expect(subscribeDuringGift({ giftTier: "silver", giftEndsAt, chosenTier: "platinum", now }).refuse).toBe(true);
  });
});

describe("one code per payment", () => {
  const session: PaidSession = {
    id: "cs_1", mode: "payment", payment_status: "paid", created: now / 1000, amount_total: 6750, payment_intent: "pi_1",
    metadata: { kind: "gift_pack", buyer_id: "buyer", tier: "silver", months: "3" },
  };
  const store = (reversed = false) => {
    const rows: NewGift[] = [];
    const deps: FulfilDeps = {
      env: "sandbox",
      exists: async (id) => rows.some((r) => r.stripe_checkout_session_id === id),
      paymentReversed: async () => reversed,
      insert: async (g) => { rows.push(g); },
      newCode: () => "GIFT-AAAA-BBBB",
    };
    return { rows, deps };
  };
  it("creates one code however often the payment is confirmed", async () => {
    const { rows, deps } = store();
    await fulfilGift(deps, session);
    await fulfilGift(deps, session);
    expect(rows.map((r) => [r.tier, r.months, r.amount_minor])).toEqual([["silver", 3, 6750]]);
  });
  it("creates nothing before the money is in", async () => {
    const { rows, deps } = store();
    await fulfilGift(deps, { ...session, payment_status: "unpaid" });
    expect(rows).toEqual([]);
  });
  it("marks the code refunded when the money already went back", async () => {
    const { rows, deps } = store(true);
    await fulfilGift(deps, session);
    expect(giftStatus({ ...bought, refunded_at: rows[0].refunded_at }, now)).toBe("Refunded");
  });
});
