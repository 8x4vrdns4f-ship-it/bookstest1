// Every number in the partner programme. Pure — also imported by the app.
export const PARTNER_CONFIG = {
  commissionPercent: 40,
  commissionMonths: 6,
  monthlyCapMinor: 4000,
  annualCapMinor: 24000,
  clearingDays: 30,
  minPayoutMinor: 2000,
  demoDays: 60,
  /** A referral click counts for this long before sign-up. */
  attributionDays: 30,
  /** Only accounts created this recently can be claimed. */
  newAccountDays: 30,
} as const;
