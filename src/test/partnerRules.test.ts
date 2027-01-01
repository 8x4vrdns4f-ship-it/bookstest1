import { describe, it, expect, beforeEach } from "vitest";
import {
  canDoAction, claimProblem, codeFromBytes, demoActive, demoGrantEnd, detectPlatform, normaliseCode, pickReferral, type ClaimInput,
} from "../../supabase/functions/_shared/partner-rules";
import { hasEarlierSubscription } from "../../supabase/functions/_shared/subscription-history";
import {
  captureFromSearch, forgetReferral, REFERRAL_KEY, setReferralConsent,
} from "@/lib/referral";

const DAY = 24 * 60 * 60 * 1000;
const now = Date.UTC(2027, 0, 10);

const ok: ClaimInput = {
  live: true, alreadyReferred: false, accountCreatedAt: now - DAY, now, isStaff: false, isBusiness: true,
  userId: "new", userEmail: "new@shop.com",
  partner: { userId: "p", email: "partner@else.com", status: "accepted" },
  hasEarlierSubscription: false,
};

describe("claiming a referral", () => {
  it("claims a new business account", () => expect(claimProblem(ok)).toBeNull());
  it("claims nothing while the programme is off", () => expect(claimProblem({ ...ok, live: false })).toBe("programme_off"));
  it("claims only once", () => expect(claimProblem({ ...ok, alreadyReferred: true })).toBe("already_referred"));
  it("never for yourself: same user or same email", () => {
    expect(claimProblem({ ...ok, userId: "p" })).toBe("self_referral");
    expect(claimProblem({ ...ok, userEmail: "Partner+2@else.com" })).toBe("self_referral");
    expect(claimProblem({
      ...ok, userEmail: "jo.bloggs@gmail.com", partner: { ...ok.partner!, email: "jobloggs@googlemail.com" },
    })).toBe("self_referral");
  });
  it("only a new account with no earlier subscription", () => {
    expect(claimProblem({ ...ok, accountCreatedAt: now - 31 * DAY })).toBe("account_not_new");
    expect(claimProblem({ ...ok, hasEarlierSubscription: true })).toBe("had_subscription");
  });
  it("never staff accounts", () => expect(claimProblem({ ...ok, isStaff: true })).toBe("not_a_business"));
  it("needs an accepted partner", () => {
    expect(claimProblem({ ...ok, partner: { ...ok.partner!, status: "pending" } })).toBe("unknown_code");
  });
});

describe("attribution", () => {
  const click = (code: string, daysBefore: number) => ({ code, at: now - daysBefore * DAY, source: "link" as const });
  it("last click wins", () => expect(pickReferral([click("AAAAAA2", 5), click("BBBBBB2", 1)], now)?.code).toBe("BBBBBB2"));
  it("lasts 30 days", () => {
    expect(pickReferral([click("CCCCCC2", 30)], now)?.code).toBe("CCCCCC2");
    expect(pickReferral([click("CCCCCC2", 31)], now)).toBeNull();
  });
  it("ignores clicks made after the account existed", () => expect(pickReferral([click("DDDDDD2", -1)], now)).toBeNull());
});

describe("referral codes", () => {
  it("ignores the site's existing ?ref= tags", () => {
    for (const tag of ["booking-page", "email", "widget", "founding-banner", "confirmation-email"]) {
      expect(normaliseCode(tag)).toBeNull();
    }
  });
  it("accepts every code we generate", () => {
    expect(normaliseCode(codeFromBytes(new Uint8Array([0, 40, 90, 130, 170, 210, 255])))).not.toBeNull();
  });
});

describe("referral storage needs consent", () => {
  beforeEach(() => { forgetReferral(); localStorage.clear(); });
  it("writes nothing before Accept", () => {
    captureFromSearch("?ref=abcd234");
    expect(localStorage.length).toBe(0);
    setReferralConsent(true);
    expect(localStorage.getItem(REFERRAL_KEY)).toContain("ABCD234");
  });
  it("stores no code after a refusal", () => {
    captureFromSearch("?ref=abcd234");
    setReferralConsent(false);
    captureFromSearch("?ref=efgh567");
    expect(localStorage.getItem(REFERRAL_KEY)).toBeNull();
  });
});

describe("creator demo", () => {
  it("is given once and lasts 60 days", () => {
    expect(demoGrantEnd(false, now)?.getTime()).toBe(now + 60 * DAY);
    expect(demoGrantEnd(true, now)).toBeNull();
  });
  it("ends by itself", () => {
    const end = new Date(now + 60 * DAY).toISOString();
    expect(demoActive(end, now + 59 * DAY)).toBe(true);
    expect(demoActive(end, now + 60 * DAY)).toBe(false);
  });
});

describe("partner manager role", () => {
  const manager = { isAdmin: false, isManager: true };
  it("can decide applications and review videos", () => {
    expect(canDoAction("decide", manager)).toBe(true);
    expect(canDoAction("review_video", manager)).toBe(true);
  });
  it("cannot use the switch or change roles", () => {
    for (const a of ["set_live", "list_managers", "add_manager", "remove_manager"] as const) {
      expect(canDoAction(a, manager)).toBe(false);
    }
  });
  it("others can do nothing", () => expect(canDoAction("decide", { isAdmin: false, isManager: false })).toBe(false));
});

describe("video links", () => {
  it("detects the platform from the link", () => {
    expect(detectPlatform("https://www.tiktok.com/@a/video/1")).toBe("tiktok");
    expect(detectPlatform("https://instagram.com/reel/x")).toBe("instagram");
    expect(detectPlatform("https://youtu.be/x")).toBe("youtube");
    expect(detectPlatform("https://tiktok.com.evil.example/x")).toBeNull();
  });
});

describe("free trial eligibility (Step 0)", () => {
  const admin = (row: unknown, gifts: unknown[] = []) => ({
    from: (table: string) => ({
      select: () => ({
        eq: () => table === "subscriptions"
          ? { maybeSingle: async () => ({ data: row, error: null }) }
          : { limit: async () => ({ data: gifts, error: null }) },
      }),
    }),
  });
  const stripe = (subs: unknown[]) => ({
    customers: { list: async () => ({ data: [{ id: "cus" }] }) },
    subscriptions: { list: async () => ({ data: subs }), search: async () => ({ data: [] }) },
  });
  const user = { userId: "u", email: "u@shop.com" };
  const blankRow = { stripe_subscription_id: null, price_id: null, canceled_at: null };

  it("a record written at sign-in does not block the trial", async () => {
    expect(await hasEarlierSubscription(admin(blankRow), stripe([]), user)).toBe(false);
  });
  it("an earlier Stripe subscription or gift does", async () => {
    expect(await hasEarlierSubscription(admin(blankRow), stripe([{ id: "sub" }]), user)).toBe(true);
    expect(await hasEarlierSubscription(admin(blankRow, [{ id: "g" }]), stripe([]), user)).toBe(true);
  });
});
