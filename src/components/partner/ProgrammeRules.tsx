import { PARTNER_CONFIG as C } from "../../../supabase/functions/_shared/partner-config";

const pounds = (minor: number) => `£${(minor / 100).toLocaleString("en-GB")}`;

/** The programme rules in plain words, read from the one config file. */
export default function ProgrammeRules() {
  const rules = [
    `Share your link. When a new business signs up through it and pays for a plan, you earn ${C.commissionPercent}% of what they pay for their first ${C.commissionMonths} paid months.`,
    `Up to ${pounds(C.monthlyCapMinor)} a month for each business. Annual plans pay once, up to ${pounds(C.annualCapMinor)}.`,
    "Nothing is earned during a free trial or on booking fees.",
    `Each commission waits ${C.clearingDays} days. It is cancelled if the payment is refunded or disputed in that time.`,
    `Cleared money of ${pounds(C.minPayoutMinor)} or more is paid out on the 1st of each month. Smaller amounts carry over.`,
  ];
  return (
    <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
      {rules.map((r) => <li key={r}>{r}</li>)}
    </ul>
  );
}
