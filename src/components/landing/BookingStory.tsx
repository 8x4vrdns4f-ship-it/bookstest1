import dashboardShot from "@/assets/shot-dashboard.jpg";
import calendarShot from "@/assets/shot-calendar.jpg";
import widgetShotAsset from "@/assets/shot-widget.jpg.asset.json";
import Section from "./ui/Section";
import SectionHeading from "./ui/SectionHeading";
import BrowserFrame from "./ui/BrowserFrame";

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
    <Section>
      <SectionHeading
        title="How a booking works"
        description="A clear path from a client's request to a confirmed visit, with you approving every booking."
      />
      <div className="mt-14 space-y-16 md:mt-20 md:space-y-24">
        {steps.map((step, index) => (
          <article key={step.number} className="grid items-center gap-8 lg:grid-cols-[0.72fr_1.28fr] lg:gap-16">
            <div className={index % 2 === 1 ? "lg:order-2" : undefined}>
              <span className="text-sm font-semibold tracking-wide text-primary">{step.number}</span>
              <h3 className="mt-3 text-2xl font-semibold tracking-tight text-foreground md:text-3xl">{step.title}</h3>
              <p className="mt-4 max-w-[52ch] text-base leading-7 text-muted-foreground">{step.text}</p>
            </div>
            <BrowserFrame label={step.label} className={index % 2 === 1 ? "lg:order-1" : undefined}>
              <div className={index === 0 ? "bg-background/40 px-8 py-5 sm:px-16" : "bg-background/40"}>
                <img
                  src={step.image}
                  alt={step.alt}
                  width={step.width}
                  height={step.height}
                  loading="lazy"
                  decoding="async"
                  className={index === 0 ? "mx-auto block max-h-[520px] w-auto max-w-full rounded-lg" : "block h-auto w-full"}
                />
              </div>
            </BrowserFrame>
          </article>
        ))}
      </div>
    </Section>
  );
}
