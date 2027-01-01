// Paid gift-month packs: the one config and the rules. Pure (no Deno or browser
// APIs) so the app and the tests import it too. Amounts in pence.
import { PLAN_PRICES, type PlanTier } from "./plan-prices.ts";

export const GIFT_PACKS = [
  { months: 1, discountPercent: 0 },
  { months: 3, discountPercent: 10 },
  { months: 6, discountPercent: 15 },
] as const;
export const GIFT_EXPIRY_MONTHS = 12;
export const GIFT_REFUND_DAYS = 14;
/** Stripe needs a first billing date at least 48 hours ahead; one hour spare. */
const MIN_DEFER_MS = 49 * 60 * 60 * 1000;

export const isGiftTier = (t: unknown): t is PlanTier => t === "silver" || t === "gold" || t === "platinum";
export const isPackSize = (months: unknown): boolean => GIFT_PACKS.some((p) => p.months === months);

const monthlyMinor = (tier: PlanTier) => PLAN_PRICES[`${tier}_monthly`].amountMinor;

export function packPriceMinor(tier: PlanTier, months: number): number {
  const pack = GIFT_PACKS.find((p) => p.months === months);
  if (!pack) throw new Error("Unknown pack");
  return Math.round((monthlyMinor(tier) * months * (100 - pack.discountPercent)) / 100);
}

/** What a paying subscriber gets as account credit: the gift tier's monthly price times the months. */
export const giftCreditMinor = (tier: PlanTier, months: number): number => monthlyMinor(tier) * months;

/** Calendar months, clamped like the database (31 Jan + 1 month = 28 Feb). */
export function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const last = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(date.getUTCDate(), last));
  return result;
}

export type GiftRow = {
  stripe_checkout_session_id?: string | null;
  created_at: string;
  redeemed_at?: string | null;
  expires_at?: string | null;
  refunded_at?: string | null;
  stripe_refund_id?: string | null;
};

export type GiftStatus = "Active" | "Used" | "Expired" | "Refunded";

export function giftStatus(g: GiftRow, now = Date.now()): GiftStatus {
  if (g.refunded_at) return "Refunded";
  if (g.redeemed_at) return "Used";
  if (g.expires_at && new Date(g.expires_at).getTime() <= now) return "Expired";
  return "Active";
}

/** Bought, never used, within 14 days. A refund that wasn't confirmed can be retried. */
export function canRefundGift(g: GiftRow, now = Date.now()): boolean {
  if (!g.stripe_checkout_session_id || g.redeemed_at || g.stripe_refund_id) return false;
  if (g.refunded_at) return true;
  return now - new Date(g.created_at).getTime() <= GIFT_REFUND_DAYS * 86400_000;
}

export type RedeemRoute = "demo" | "running" | "trial" | "credit" | "access";

/** What redeeming a bought code does for this account. */
export function redeemRoute(i: { demo: boolean; giftRunning: boolean; subscriptionStatus: string | null }): RedeemRoute {
  if (i.demo) return "demo";
  if (i.giftRunning) return "running";
  if (i.subscriptionStatus === "trialing") return "trial";
  if (i.subscriptionStatus === "active" || i.subscriptionStatus === "past_due") return "credit";
  return "access";
}

/**
 * Someone with bought gift months running subscribes: same plan starts billing
 * when the gift ends; another plan waits until then, so no paid time is lost
 * and a higher plan is never free.
 */
export function subscribeDuringGift(i: { giftTier: string; giftEndsAt: number; chosenTier: string; now: number }):
  { refuse: boolean; trialEnd: number | null } {
  if (i.giftEndsAt <= i.now) return { refuse: false, trialEnd: null };
  if (i.chosenTier !== i.giftTier) return { refuse: true, trialEnd: null };
  const defer = i.giftEndsAt - i.now >= MIN_DEFER_MS;
  return { refuse: false, trialEnd: defer ? Math.floor(i.giftEndsAt / 1000) : null };
}

// No I, L, O, 0 or 1, which are easy to mistype.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** "GIFT-XXXX-XXXX" from 8 random bytes. */
export function giftCodeFromBytes(bytes: Uint8Array): string {
  const chars = Array.from(bytes.slice(0, 8), (b) => ALPHABET[b % ALPHABET.length]).join("");
  return `GIFT-${chars.slice(0, 4)}-${chars.slice(4)}`;
}

// ---------- flows over injected deps, so they are tested without Stripe ----------

export type PaidSession = {
  id: string;
  mode: string;
  payment_status: string;
  created: number;
  amount_total: number | null;
  payment_intent: string | { id: string } | null;
  metadata: Record<string, string> | null;
};

export type NewGift = {
  code: string;
  tier: PlanTier;
  months: number;
  created_by: string;
  stripe_checkout_session_id: string;
  stripe_payment_intent_id: string;
  amount_minor: number | null;
  environment: string;
  expires_at: string;
  refunded_at: string | null;
  stripe_refund_id: string | null;
};

export interface FulfilDeps {
  env: string;
  exists(sessionId: string): Promise<boolean>;
  /** True when the money has since been refunded or disputed. */
  paymentReversed(paymentIntentId: string): Promise<boolean>;
  /** Must do nothing when the session already has a code. */
  insert(gift: NewGift): Promise<void>;
  newCode(): string;
}

/** One code per paid checkout, however many times this is called. */
export async function fulfilGift(d: FulfilDeps, s: PaidSession): Promise<boolean> {
  const meta = s.metadata ?? {};
  if (meta.kind !== "gift_pack" || s.mode !== "payment" || s.payment_status !== "paid") return false;
  const months = Number(meta.months);
  const intent = typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id;
  if (!meta.buyer_id || !isGiftTier(meta.tier) || !isPackSize(months) || !intent) return false;
  if (await d.exists(s.id)) return false;
  const reversed = await d.paymentReversed(intent);
  await d.insert({
    code: d.newCode(), tier: meta.tier, months, created_by: meta.buyer_id,
    stripe_checkout_session_id: s.id, stripe_payment_intent_id: intent, amount_minor: s.amount_total,
    environment: d.env, expires_at: addMonths(new Date(s.created * 1000), GIFT_EXPIRY_MONTHS).toISOString(),
    refunded_at: reversed ? new Date().toISOString() : null, stripe_refund_id: reversed ? "stripe" : null,
  });
  return true;
}

export interface CreditDeps {
  findCredit(customerId: string, codeId: string): Promise<string | null>;
  createCredit(customerId: string, amountMinor: number, codeId: string): Promise<string>;
  saveCredit(codeId: string, creditId: string): Promise<void>;
  /** Frees the code again. Only when Stripe certainly added no credit. */
  release(codeId: string): Promise<void>;
  definitelyNotSent(error: unknown): boolean;
}

/** Adds the credit for a code already claimed. Safe to retry. */
export async function applyGiftCredit(d: CreditDeps, i: { codeId: string; customerId: string; amountMinor: number }): Promise<void> {
  let creditId = await d.findCredit(i.customerId, i.codeId);
  if (!creditId) {
    try {
      creditId = await d.createCredit(i.customerId, i.amountMinor, i.codeId);
    } catch (e) {
      if (d.definitelyNotSent(e)) await d.release(i.codeId);
      throw e;
    }
  }
  await d.saveCredit(i.codeId, creditId);
}
