import { CalendarRange, CreditCard, UsersRound, CalendarClock, Star, ChartNoAxesCombined } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import DemoBookingWidget from "./DemoBookingWidget";
import Section from "./ui/Section";
import SectionHeading from "./ui/SectionHeading";

function FeatureTile({ icon: Icon, title, text, className = "" }: { icon: LucideIcon; title: string; text: string; className?: string }) {
  return (
    <article className={`rounded-2xl border border-border bg-card/40 p-6 transition-colors hover:border-border/80 hover:bg-card/60 ${className}`}>
      <Icon className="h-5 w-5 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
      <h3 className="mt-5 text-lg font-semibold text-foreground">{title}</h3>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">{text}</p>
    </article>
  );
}

export default function FeaturesBento() {
  return (
    <Section className="border-t border-border">
      <SectionHeading
        eyebrow="Everything in one place"
        title="The tools your day depends on"
        description="Take bookings online, organise your team and give clients an easy way to manage their appointments."
      />
      <div className="mt-12 grid gap-5 lg:grid-cols-12">
        <article id="try-demo" className="rounded-2xl border border-border bg-card/40 p-6 md:p-8 lg:col-span-7 lg:row-span-2">
          <CalendarRange className="h-5 w-5 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
          <h3 className="mt-5 text-xl font-semibold text-foreground">Your booking page and embeddable widget</h3>
          <p className="mt-3 max-w-[55ch] text-sm leading-6 text-muted-foreground">
            Clients choose a service, person and available time. Try the sample booking flow below. Nothing is saved or sent.
          </p>
          <div className="mx-auto mt-7 max-w-md">
            <DemoBookingWidget embedded />
          </div>
        </article>
        <FeatureTile
          icon={CreditCard}
          title="Deposits when you accept"
          text="Connect Stripe, save the client's card at booking and charge the deposit only when you accept. Payouts go to your bank."
          className="lg:col-span-5"
        />
        <FeatureTile
          icon={UsersRound}
          title="Staff, shifts and time off"
          text="Set weekly schedules, adjust individual days and manage leave so clients only request times that fit your team."
          className="lg:col-span-5"
        />
        <FeatureTile
          icon={CalendarClock}
          title="A client self-service portal"
          text="Clients can reschedule or cancel from a secure link, within the cancellation policy you choose."
          className="lg:col-span-4"
        />
        <FeatureTile
          icon={Star}
          title="Reviews and waitlist"
          text="Ask clients for reviews after their visit and let them join a waitlist when your diary is full."
          className="lg:col-span-4"
        />
        <FeatureTile
          icon={ChartNoAxesCombined}
          title="Useful business insights"
          text="See bookings, revenue and no-shows in one place, with more detailed reports on Gold and Platinum."
          className="lg:col-span-4"
        />
      </div>
    </Section>
  );
}
