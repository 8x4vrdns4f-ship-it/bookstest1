// The referral code a visitor arrived with. Before consent it lives only in
// memory (and the URL); it is written to this device only after Accept.
import { normaliseCode, type ReferralSource } from "../../supabase/functions/_shared/partner-rules";
import { PARTNER_CONFIG } from "../../supabase/functions/_shared/partner-config";

export type Referral = { code: string; at: number; source: ReferralSource };
export type ReferralConsent = "accepted" | "rejected" | null;

export const REFERRAL_KEY = "booksuite:referral";
export const REFERRAL_CONSENT_KEY = "booksuite:referral-consent";
const MAX_AGE = PARTNER_CONFIG.attributionDays * 24 * 60 * 60 * 1000;

let pending: Referral | null = null;
let version = 0;
const listeners = new Set<() => void>();
const emit = () => {
  version += 1;
  listeners.forEach((l) => l());
};

const read = (key: string): string | null => {
  try { return localStorage.getItem(key); } catch { return null; }
};
const write = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { /* storage unavailable */ }
};

export const subscribeReferral = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const referralVersion = () => version;

export function referralConsent(): ReferralConsent {
  const v = read(REFERRAL_CONSENT_KEY);
  return v === "accepted" || v === "rejected" ? v : null;
}

function storedReferral(now = Date.now()): Referral | null {
  if (referralConsent() !== "accepted") return null;
  try {
    const r = JSON.parse(read(REFERRAL_KEY) ?? "null") as Referral | null;
    if (!r || !normaliseCode(r.code) || now - r.at > MAX_AGE) {
      if (r) write(REFERRAL_KEY, null);
      return null;
    }
    return r;
  } catch {
    return null;
  }
}

export const pendingReferral = () => pending;
/** The click from this visit wins over an older saved one (last click wins). */
export const currentReferral = (now = Date.now()): Referral | null => pending ?? storedReferral(now);

export function rememberReferral(r: Referral) {
  pending = r;
  if (referralConsent() === "accepted") write(REFERRAL_KEY, JSON.stringify(r));
  emit();
}

/** Reads ?ref= from a page address. `counted` marks our own redirect back. */
export function captureFromSearch(search: string, now = Date.now()): { referral: Referral; counted: boolean } | null {
  const params = new URLSearchParams(search);
  const code = normaliseCode(params.get("ref"));
  if (!code) return null;
  const rt = Number(params.get("rt"));
  const referral: Referral = {
    code,
    at: rt > 0 && rt <= now && now - rt <= MAX_AGE ? rt : now,
    source: params.get("rs") === "code" ? "code" : "link",
  };
  rememberReferral(referral);
  return { referral, counted: params.get("rc") === "1" };
}

/** Carries the code through a redirect (Google sign-in) without storing it. */
export function referralQuery(): string {
  const r = currentReferral();
  return r ? new URLSearchParams({ ref: r.code, rt: String(r.at), rs: r.source, rc: "1" }).toString() : "";
}

export function setReferralConsent(accepted: boolean) {
  write(REFERRAL_CONSENT_KEY, accepted ? "accepted" : "rejected");
  write(REFERRAL_KEY, accepted && pending ? JSON.stringify(pending) : null);
  emit();
}

export function forgetReferral() {
  pending = null;
  write(REFERRAL_KEY, null);
  write(REFERRAL_CONSENT_KEY, null);
  emit();
}
