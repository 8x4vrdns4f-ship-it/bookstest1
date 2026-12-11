import dashboardShot from "@/assets/shot-dashboard.jpg";
import calendarShot from "@/assets/shot-calendar.jpg";
import widgetShotAsset from "@/assets/shot-widget.jpg.asset.json";
import Section from "./ui/Section";
import SectionHeading from "./ui/SectionHeading";

const steps = [
  {
    number: "01",
    title: "A client chooses a time",
    text: "They request a service and an available time on your booking page or the widget embedded on your website.",
    image: widgetShotAsset.url,
    width: 905,
    height: 1323,
    label: "Your booking page",
    alt: "A BookSuite booking page with services and available times",
  },
  {
    number: "02",
    title: "You stay in control",
    text: "Accept the request and the deposit is charged. The client then receives a confirmation email with the booking details.",
    image: dashboardShot,
    width: 1600,
    height: 1008,
    label: "Owner dashboard",
    alt: "The BookSuite owner dashboard with booking requests",
  },
  {
    number: "03",
    title: "The day runs itself",
    text: "Your client gets one reminder email the day before. Connected payments are paid out to your bank weekly.",
    image: calendarShot,
    width: 1600,
    height: 1008,
    label: "Booking calendar",
    alt: "The BookSuite calendar showing the team's bookings",
  },
];

export default function BookingStory() {
  return (
    <Section className="border-y border-border bg-secondary">
      <SectionHeading
        eyebrow="How it works"
        title="How a booking works"
        description="A clear path from a client's request to a confirmed visit, with you approving every booking."
      />
      <div className="mt-14 space-y-16 md:mt-20 md:space-y-24">
        {steps.map((step, index) => (
          <article key={step.number} className={`grid items-center gap-8 lg:gap-16 ${index % 2 === 1 ? "lg:grid-cols-[1.2fr_0.8fr]" : "lg:grid-cols-[0.8fr_1.2fr]"}`}>
            <div className={index % 2 === 1 ? "lg:order-2" : undefined}>
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary text-sm font-bold text-primary-foreground">{index + 1}</span>
              <h3 className="mt-5 text-2xl font-bold tracking-tight text-foreground md:text-[1.75rem]">{step.title}</h3>
              <p className="mt-4 max-w-[52ch] text-base leading-7 text-muted-foreground">{step.text}</p>
            </div>
            <div className={`rounded-[22px] bg-gradient-to-br from-accent to-primary/20 p-4 shadow-[var(--shadow-soft)] sm:p-6 ${index % 2 === 1 ? "lg:order-1" : ""}`}>
              <div className={index === 0 ? "mx-auto aspect-[905/1160] w-full max-w-[343px] overflow-hidden rounded-xl" : "overflow-hidden rounded-xl"} aria-label={step.label}>
                <img
                  src={step.image}
                  alt={step.alt}
                  width={step.width}
                  height={step.height}
                  loading="lazy"
                  decoding="async"
                  className={index === 0 ? "block h-full w-full object-cover object-top" : "block h-auto w-full"}
                />
              </div>
            </div>
          </article>
        ))}
      </div>
    </Section>
  );
}
