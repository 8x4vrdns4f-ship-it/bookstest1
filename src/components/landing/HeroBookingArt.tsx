import { Check, Inbox, Mail } from "lucide-react";

/** Decorative illustration of the accept-a-request flow. Not interactive. */
const SLOTS = ["09:00", "10:00", "11:00", "13:00", "14:00", "15:30"];

function RequestsCard() {
  return (
    <div className="lp-card p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-accent text-brand-deep">
          <Inbox className="h-4 w-4" strokeWidth={1.75} />
        </span>
        <div>
          <p className="text-sm font-semibold text-foreground">Booking requests</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">New requests from your widget. Accept to charge the deposit, decline to leave the card untouched.</p>
        </div>
      </div>
      <div className="mt-4 rounded-xl border border-border p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">Jordan Hale</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="rounded-md bg-secondary px-2 py-1 text-[11px] text-foreground">Sat 7 Nov · 10:00 · 60 min</span>
              <span className="rounded-md bg-accent px-2 py-1 text-[11px] font-medium text-brand-deep">Expires in 43h</span>
            </div>
            <p className="mt-2 text-[11px] leading-4 text-muted-foreground">Standard session · Deposit £10.00, only charged if you accept</p>
          </div>
          <div className="flex shrink-0 flex-col gap-2">
            <span className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground"><Check className="h-3.5 w-3.5" />Accept</span>
            <span className="inline-flex h-8 items-center justify-center rounded-lg border border-border px-3 text-xs font-medium text-foreground">Decline</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function ToastCard() {
  return (
    <div className="lp-card flex items-start gap-3 p-4">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-success/15 text-success"><Check className="h-4 w-4" strokeWidth={2.5} /></span>
      <div>
        <p className="text-sm font-semibold text-foreground">Booking accepted</p>
        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">Deposit charged and customer emailed.</p>
      </div>
    </div>
  );
}

export default function HeroBookingArt() {
  return (
    <div aria-hidden="true" className="pointer-events-none select-none">
      {/* Phones and tablets: two cards stacked */}
      <div className="space-y-4 lg:hidden">
        <RequestsCard />
        <ToastCard />
      </div>

      {/* Desktop composition */}
      <div className="relative hidden h-[580px] lg:block">
        <div className="absolute inset-y-6 left-8 right-6 rounded-[28px] border border-border bg-gradient-to-br from-accent to-secondary" />
        <div className="absolute right-6 top-6 inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-[11px] font-medium text-foreground shadow-[var(--shadow-soft)]">
          <Mail className="h-3.5 w-3.5 text-brand-deep" /> Confirmation email sent to Jordan
        </div>
        <div className="absolute left-20 right-10 top-16">
          <RequestsCard />
        </div>
        <div className="lp-card absolute bottom-0 left-0 w-[250px] p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Start time · Sat 7 Nov</p>
          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {SLOTS.map((slot) => (
              <span key={slot} className={`rounded-md py-1.5 text-center text-xs font-medium ${slot === "10:00" ? "bg-primary text-primary-foreground" : "border border-border text-foreground"}`}>{slot}</span>
            ))}
          </div>
          <span className="mt-3 flex h-9 items-center justify-center rounded-lg bg-foreground text-xs font-semibold text-background">Request Booking</span>
        </div>
        <div className="absolute bottom-10 right-0 w-[270px]">
          <ToastCard />
        </div>
      </div>
    </div>
  );
}
