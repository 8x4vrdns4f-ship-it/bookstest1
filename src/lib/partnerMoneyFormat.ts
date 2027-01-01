/** Pence to "£12.50". */
export const poundsExact = (minor: number) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(minor / 100);

/** "2027-02-01" or a timestamp to "1 February 2027", in UK time. */
export const longDate = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });

/** "2027-02" to "February 2027". */
export const monthName = (period: string) =>
  new Date(`${period}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "Europe/London" });
