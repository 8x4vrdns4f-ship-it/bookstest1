// Daily scheduled job: settles any unfinished payout, records commission from
// paid subscription invoices, then reverses or clears pending commission.
// Safe to run repeatedly. Only the managed scheduler can call it.
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { checkPendingCommissions, reconcilePayouts, recordCommissions } from "../_shared/partner-money.ts";
import { partnerMoneyDeps } from "../_shared/partner-money-deps.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const denied = authenticateCronRequest(req);
  if (denied) return denied;
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const { commissions, payouts } = partnerMoneyDeps();
    await reconcilePayouts(payouts);
    const recorded = await recordCommissions(commissions);
    const checked = await checkPendingCommissions(commissions);
    console.log("partner-commissions", JSON.stringify({ recorded, checked }));
    return json({ ok: true, recorded, checked });
  } catch (e) {
    console.error("partner-commissions error", e);
    return json({ error: "Job failed" }, 500);
  }
});
