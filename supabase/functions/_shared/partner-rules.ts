// Partner programme rules (pure — unit-tested in src/test/partnerRules.test.ts).
// Also imported by the app, so no Deno or browser APIs here.
import { PARTNER_CONFIG } from "./partner-config.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

export type ReferralSource = "link" | "code";
export type ReferralCandidate = { code: string; at: number; source: ReferralSource };
export type Platform = "tiktok" | "instagram" | "youtube";

export const CODE_LENGTH = 7;
// No I, L, O, 0 or 1, which are easy to mistype.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_RE = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

/** Strict on purpose: the site already uses ?ref= for tags like "booking-page". */
export function normaliseCode(value: unknown): string | null {
  const code = typeof value === "string" ? value.trim().toUpperCase() : "";
  return CODE_RE.test(code) ? code : null;
}

export function codeFromBytes(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

/** Same person check: ignores case, +tags and Gmail dots. */
export function normaliseEmail(value: string | null | undefined): string {
  const [local = "", domain = ""] = String(value ?? "").trim().toLowerCase().split("@");
  if (!local || !domain) return "";
  let name = local.split("+")[0];
  const host = domain === "googlemail.com" ? "gmail.com" : domain;
  if (host === "gmail.com") name = name.replace(/\./g, "");
  return `${name}@${host}`;
}

/**
 * Last click wins. Only clicks made before the account existed (with a few
 * minutes' slack) and no more than the attribution window before it count.
 */
export function pickReferral(candidates: ReferralCandidate[], accountCreatedAt: number): ReferralCandidate | null {
  const slack = 5 * 60 * 1000;
  return candidates
    .filter((c) => normaliseCode(c.code) && Number.isFinite(c.at))
    .filter((c) => c.at <= accountCreatedAt + slack && accountCreatedAt - c.at <= PARTNER_CONFIG.attributionDays * DAY_MS)
    .sort((a, b) => b.at - a.at)[0] ?? null;
}

export type ClaimInput = {
  live: boolean;
  alreadyReferred: boolean;
  accountCreatedAt: number;
  now: number;
  isStaff: boolean;
  isBusiness: boolean;
  userId: string;
  userEmail: string;
  partner: { userId: string; email: string; status: string } | null;
  hasEarlierSubscription: boolean;
};

/** Why a referral cannot be claimed, or null when it can. */
export function claimProblem(i: ClaimInput): string | null {
  if (!i.live) return "programme_off";
  if (i.alreadyReferred) return "already_referred";
  if (i.now - i.accountCreatedAt > PARTNER_CONFIG.newAccountDays * DAY_MS) return "account_not_new";
  if (i.isStaff || !i.isBusiness) return "not_a_business";
  if (!i.partner || i.partner.status !== "accepted") return "unknown_code";
  if (i.partner.userId === i.userId) return "self_referral";
  if (normaliseEmail(i.partner.email) && normaliseEmail(i.partner.email) === normaliseEmail(i.userEmail)) return "self_referral";
  if (i.hasEarlierSubscription) return "had_subscription";
  return null;
}

/** End of a new creator demo, or null when this person already had one. */
export function demoGrantEnd(alreadyGranted: boolean, now: number): Date | null {
  return alreadyGranted ? null : new Date(now + PARTNER_CONFIG.demoDays * DAY_MS);
}

export function demoActive(endsAt: string | null | undefined, now: number = Date.now()): boolean {
  return !!endsAt && new Date(endsAt).getTime() > now;
}

const PLATFORM_HOSTS: Record<Platform, string[]> = {
  tiktok: ["tiktok.com", "www.tiktok.com", "vm.tiktok.com", "vt.tiktok.com", "m.tiktok.com"],
  instagram: ["instagram.com", "www.instagram.com"],
  youtube: ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"],
};

export function detectPlatform(value: string): Platform | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.pathname.length < 2) return null;
    const host = url.hostname.toLowerCase();
    return (Object.keys(PLATFORM_HOSTS) as Platform[]).find((p) => PLATFORM_HOSTS[p].includes(host)) ?? null;
  } catch {
    return null;
  }
}

/** "@name", "name" or a profile link → "name". Empty → null, unusable → undefined. */
export function cleanHandle(value: unknown): string | null | undefined {
  let v = typeof value === "string" ? value.trim() : "";
  if (!v) return null;
  if (/^(https?:\/\/|www\.)/i.test(v) || v.includes("/")) {
    v = v.split(/[?#]/)[0].replace(/\/+$/, "").split("/").pop() ?? "";
  }
  v = v.replace(/^@/, "");
  return /^[A-Za-z0-9._-]{1,60}$/.test(v) ? v : undefined;
}

export type PartnerAction =
  | "decide" | "review_video" | "view_money"
  | "set_live" | "list_managers" | "add_manager" | "remove_manager";

/** Partner managers may only handle applications and videos. */
export function canDoAction(action: PartnerAction, roles: { isAdmin: boolean; isManager: boolean }): boolean {
  if (roles.isAdmin) return true;
  return roles.isManager && (action === "decide" || action === "review_video");
}

// ---------- Money: commission, reversal, clearing and payouts ----------
// All amounts are in pence.

export type BillingInterval = "month" | "year";

export type CommissionRecord = {
  /** YYYY-MM of the billing period the commission belongs to. */
  monthKey: string;
  interval: BillingInterval;
  /** How many of the paid months this row uses (annual: all that were left). */
  months: number;
  amountMinor: number;
  status: string;
};

/** A booking-cost charge on the invoice is not part of the plan. */
// deno-lint-ignore no-explicit-any
function isPlanLine(line: any): boolean {
  if (line?.metadata?.booksuite_ledger) return false;
  if (line?.parent?.type === "subscription_item_details") return true;
  // Proration lines from a mid-period plan change.
  return !!line?.parent?.invoice_item_details?.subscription;
}

/** What a line came to after discounts. */
// deno-lint-ignore no-explicit-any
function lineNet(line: any): number {
  const discounts = (line?.discount_amounts ?? []) as Array<{ amount?: number }>;
  return Number(line?.amount ?? 0) - discounts.reduce((sum, d) => sum + Number(d.amount ?? 0), 0);
}

/**
 * The part of a paid invoice that paid for the plan itself, or null when none
 * did (trials, booking-cost charges, credits).
 */
// deno-lint-ignore no-explicit-any
export function planPayment(amountPaidMinor: number, lines: any[]): { planPaidMinor: number; priceId: string; periodEnd: number } | null {
  const plan = lines.filter(isPlanLine);
  const charged = plan.filter((l) => Number(l.amount) > 0)
    .sort((a, b) => Number(b.period?.end ?? 0) - Number(a.period?.end ?? 0) || Number(b.amount) - Number(a.amount));
  const main = charged[0];
  const priceId = main?.pricing?.price_details?.price;
  if (!main || !priceId) return null;
  const planNet = plan.reduce((sum, l) => sum + lineNet(l), 0);
  const otherNet = lines.filter((l) => !isPlanLine(l)).reduce((sum, l) => sum + lineNet(l), 0);
  const planPaidMinor = Math.max(0, Math.min(planNet, amountPaidMinor - Math.max(0, otherNet)));
  if (planPaidMinor <= 0) return null;
  return {
    planPaidMinor,
    priceId: typeof priceId === "string" ? priceId : priceId.id,
    periodEnd: Number(main.period?.end ?? 0),
  };
}

export const monthKeyFor = (periodEndSeconds: number): string => new Date(periodEndSeconds * 1000).toISOString().slice(0, 7);

/** Paid months already used up. Reversed (refunded) commission does not count. */
export function monthsUsed(records: CommissionRecord[]): number {
  const live = records.filter((r) => r.status !== "reversed");
  const monthly = new Set(live.filter((r) => r.interval === "month").map((r) => r.monthKey));
  return monthly.size + live.filter((r) => r.interval === "year").reduce((sum, r) => sum + r.months, 0);
}

/** Commission on one payment by a referred business, or null when none is due. */
export function commissionFor(input: {
  interval: BillingInterval;
  planPaidMinor: number;
  monthKey: string;
  records: CommissionRecord[];
}): { amountMinor: number; months: number } | null {
  const { interval, planPaidMinor, monthKey, records } = input;
  if (planPaidMinor <= 0) return null;
  const used = monthsUsed(records);
  const full = (planPaidMinor * PARTNER_CONFIG.commissionPercent) / 100;
  const live = records.filter((r) => r.status !== "reversed");

  if (interval === "year") {
    const remaining = PARTNER_CONFIG.commissionMonths - used;
    // An annual plan pays once.
    if (remaining <= 0 || live.some((r) => r.interval === "year")) return null;
    const amountMinor = Math.min(
      Math.round((full * remaining) / 12),
      PARTNER_CONFIG.monthlyCapMinor * remaining,
      PARTNER_CONFIG.annualCapMinor,
    );
    return amountMinor > 0 ? { amountMinor, months: remaining } : null;
  }

  // A mid-month upgrade shares that month's cap and uses no extra month.
  const sameMonth = live.filter((r) => r.interval === "month" && r.monthKey === monthKey);
  if (!sameMonth.length && used >= PARTNER_CONFIG.commissionMonths) return null;
  const room = PARTNER_CONFIG.monthlyCapMinor - sameMonth.reduce((sum, r) => sum + r.amountMinor, 0);
  const amountMinor = Math.min(Math.round(full), room);
  return amountMinor > 0 ? { amountMinor, months: 1 } : null;
}

export const clearsAt = (paidAtMs: number): number => paidAtMs + PARTNER_CONFIG.clearingDays * DAY_MS;

export type ReversalEvent = { kind: "refund" | "dispute" | "credit_note"; at: number; status?: string | null };

/** Why a commission must be reversed, or null. Only events inside the waiting period count. */
export function reversalReason(events: ReversalEvent[], clearsAtMs: number): string | null {
  const hit = events.find((e) => e.at <= clearsAtMs && !["failed", "canceled", "void"].includes(String(e.status ?? "")));
  if (!hit) return null;
  return hit.kind === "dispute" ? "Payment disputed" : "Payment refunded";
}

function londonParts(now: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour") };
}

export const PAYOUT_HOUR = 9;
const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM" when it is payout time (the 1st, 09:00 UK), otherwise null. */
export function payoutPeriod(now: Date): string | null {
  const p = londonParts(now);
  return p.day === 1 && p.hour === PAYOUT_HOUR ? `${p.year}-${pad(p.month)}` : null;
}

/** Date (YYYY-MM-DD) of the next payout run. */
export function nextPayoutDate(now: Date): string {
  const p = londonParts(now);
  if (p.day === 1 && p.hour < PAYOUT_HOUR) return `${p.year}-${pad(p.month)}-01`;
  return p.month === 12 ? `${p.year + 1}-01-01` : `${p.year}-${pad(p.month + 1)}-01`;
}

export const payoutKey = (partnerId: string, period: string): string => `partner-payout-${partnerId}-${period}`;

/** True when Stripe certainly refused the request, so no money moved. */
export function definitelyNotSent(error: unknown): boolean {
  const status = Number((error as { statusCode?: number })?.statusCode);
  return status >= 400 && status < 500 && status !== 408 && status !== 409;
}
