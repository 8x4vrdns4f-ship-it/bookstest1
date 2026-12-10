import { Link } from "react-router-dom";
import Container from "./ui/Container";

const industries = [
  { label: "salons", slug: "hair-salons" },
  { label: "barbers", slug: "barbers" },
  { label: "gyms", slug: "personal-trainers" },
  { label: "clinics", slug: "massage-therapists" },
  { label: "tutors", slug: "driving-instructors" },
  { label: "trades", slug: "car-detailing" },
  { label: "rentals", slug: "rentals" },
];

export default function IndustriesRow() {
  return (
    <section className="py-8 md:py-10" aria-label="Industries">
      <Container>
        <p className="flex flex-wrap items-center justify-center gap-2 text-sm text-muted-foreground">
          <span className="mr-2 text-muted-foreground">Built for</span>
          {industries.map((industry) => (
            <span key={industry.slug} className="contents">
              <Link className="inline-flex min-h-11 items-center rounded-full border border-border bg-card px-4 font-medium capitalize text-foreground transition-colors hover:border-primary/60 md:min-h-9" to={`/for/${industry.slug}`}>
                {industry.label}
              </Link>
            </span>
          ))}
        </p>
      </Container>
    </section>
  );
}
