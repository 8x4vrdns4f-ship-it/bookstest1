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
    <section className="border-y border-border py-8 md:py-10" aria-label="Industries">
      <Container>
        <p className="flex flex-wrap items-center gap-x-1 gap-y-1 text-sm leading-7 text-muted-foreground">
          <span className="mr-1 text-foreground">Built for</span>
          {industries.map((industry, index) => (
            <span key={industry.slug}>
              <Link className="inline-flex min-h-11 items-center transition-colors hover:text-primary md:min-h-0" to={`/for/${industry.slug}`}>
                {industry.label}
              </Link>
              {index < industries.length - 1 && <span className="ml-1 text-muted-foreground/50">·</span>}
            </span>
          ))}
        </p>
      </Container>
    </section>
  );
}
