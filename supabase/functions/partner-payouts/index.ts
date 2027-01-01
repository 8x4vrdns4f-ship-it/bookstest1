// Monthly scheduled job: one Stripe transfer to each partner with enough cleared
// commission. Scheduled at 08:00 and 09:00 UTC on the 1st, and acts only on the
// run that is 09:00 in London. Only the managed scheduler can call it.
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { checkPendingCommissions, reconcilePayouts, runPayouts } from "../_shared/partner-money.ts";
import { partnerMoneyDeps } from "../_shared/partner-money-deps.ts";
import { payoutPeriod } from "../_shared/partner-rules.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const denied = authenticateCronRequest(req);
  if (denied) return denied;
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const period = payoutPeriod(new Date());
    if (!period) return json({ ok: true, skipped: "not 09:00 UK on the 1st" });

    const { commissions, payouts } = partnerMoneyDeps();
    await reconcilePayouts(payouts);
    // Check refunds and disputes once more before any money moves.
    const checked = await checkPendingCommissions(commissions);
    const result = await runPayouts(payouts, period);
    console.log("partner-payouts", JSON.stringify({ period, checked, result }));
    return json({ ok: true, period, checked, result });
  } catch (e) {
    console.error("partner-payouts error", e);
    return json({ error: "Job failed" }, 500);
  }
});
