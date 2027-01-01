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
  | "decide" | "review_video"
  | "set_live" | "list_managers" | "add_manager" | "remove_manager";

/** Partner managers may only handle applications and videos. */
export function canDoAction(action: PartnerAction, roles: { isAdmin: boolean; isManager: boolean }): boolean {
  if (roles.isAdmin) return true;
  return roles.isManager && (action === "decide" || action === "review_video");
}
