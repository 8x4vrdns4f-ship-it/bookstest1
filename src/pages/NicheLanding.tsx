import { Link, Navigate, useParams } from "react-router-dom";
import { Check, Clock, Plus } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import SEO from "@/components/SEO";
import JsonLd from "@/components/JsonLd";
import { Button } from "@/components/ui/button";
import { NICHES, getNiche } from "@/lib/niches";
import { useLocale } from "@/contexts/LocaleContext";
import Container from "@/components/landing/ui/Container";
import Section from "@/components/landing/ui/Section";
import SectionHeading from "@/components/landing/ui/SectionHeading";
import CtaCard from "@/components/landing/ui/CtaCard";

const SITE = "https://booksuite.online";
const TRUST = ["30-day free trial", "Card required", "Cancel any time"];

const NicheLanding = () => {
  const { slug } = useParams();
  const { t } = useLocale();
  const niche = getNiche(slug);
  if (!niche) return <Navigate to="/" replace />;

  const url = `${SITE}/for/${niche.slug}`;
  const ld = [
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: `BookSuite for ${niche.name}`,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      url,
      description: niche.seoDescription,
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: niche.faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE },
        { "@type": "ListItem", position: 2, name: niche.name, item: url },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SEO title={niche.seoTitle} description={niche.seoDescription} path={`/for/${niche.slug}`} />
      <JsonLd data={ld} />
      <Navbar />
      <main className="flex-1">
        <section className="relative overflow-hidden">
          <div aria-hidden="true" className="pointer-events-none absolute -right-40 -top-40 h-[560px] w-[560px] rounded-full bg-primary/10 blur-3xl" />
          <Container className="relative pb-[72px] pt-10 md:pb-24 md:pt-20">
            <p className="mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-brand-deep">BookSuite for {niche.name}</p>
            <h1 className="text-balance-safe max-w-3xl text-[clamp(2.25rem,5vw,3.5rem)] font-extrabold leading-[1.06] tracking-[-0.035em] text-foreground">{niche.headline}</h1>
            <p className="mt-6 max-w-[58ch] text-base leading-7 text-muted-foreground md:text-lg md:leading-8">{niche.subheadline}</p>
            <div className="mt-8 flex flex-col gap-3 min-[420px]:flex-row">
              <Button asChild size="lg" className="h-12 rounded-xl px-6 font-semibold shadow-[0_8px_24px_-10px_hsl(var(--primary)/0.7)]">
                <Link to="/auth?mode=signup">Start your 30-day free trial</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 rounded-xl bg-card px-6 font-semibold">
                <Link to="/pricing">{t("hero.pricing")}</Link>
              </Button>
            </div>
            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
              {TRUST.map((item) => (
                <li key={item} className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-brand-deep" strokeWidth={2} aria-hidden="true" />{item}
                </li>
              ))}
            </ul>
          </Container>
        </section>

        <Section className="border-y border-border bg-secondary">
          <SectionHeading title="Sound familiar?" />
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {niche.pains.map((p) => (
              <div key={p.title} className="lp-card p-6">
                <h3 className="font-semibold text-foreground">{p.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{p.body}</p>
              </div>
            ))}
          </div>
        </Section>

        <Section>
          <SectionHeading title={`How BookSuite helps ${niche.name.toLowerCase()}`} />
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {niche.features.map((f) => (
              <div key={f.title} className="lp-card p-6">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent"><Check className="h-5 w-5 text-brand-deep" strokeWidth={2} aria-hidden="true" /></span>
                <h3 className="mt-4 font-semibold text-foreground">{f.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{f.body}</p>
              </div>
            ))}
          </div>

          <div className="lp-card mt-12 p-6 md:p-8">
            <h2 className="text-xl font-bold text-foreground md:text-2xl">What your booking page could look like</h2>
            <p className="mt-2 text-sm text-muted-foreground">Example services: you set your own names, times and prices.</p>
            <ul className="mt-6 divide-y divide-border">
              {niche.exampleServices.map((s) => (
                <li key={s.name} className="flex items-center justify-between gap-4 py-3">
                  <span className="font-medium text-foreground">{s.name}</span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-sm text-muted-foreground"><Clock size={14} aria-hidden="true" /> {s.duration}</span>
                </li>
              ))}
            </ul>
          </div>
        </Section>

        <Section className="border-y border-border bg-secondary">
          <div className="grid gap-10 lg:grid-cols-[0.72fr_1.28fr] lg:gap-20">
            <div>
              <SectionHeading title="Questions" />
              {niche.relatedGuide && (
                <Link to={`/guides/${niche.relatedGuide.slug}`} className="lp-card mt-8 block p-6 transition-colors hover:border-primary/50">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-deep">Related guide</p>
                  <h2 className="mt-2 font-semibold text-foreground">{niche.relatedGuide.title}</h2>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{niche.relatedGuide.excerpt}</p>
                </Link>
              )}
            </div>
            <div className="border-t border-border">
              {niche.faqs.map((f) => (
                <details key={f.q} className="group border-b border-border">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-6 py-5 text-base font-semibold text-foreground [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <Plus className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-45" aria-hidden="true" />
                  </summary>
                  <p className="max-w-[65ch] pb-6 pr-8 text-base leading-7 text-muted-foreground">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </Section>

        <Section>
          <CtaCard title="Ready to fill your diary?" note="Set up in minutes. 30 days free (card required, cancel before it ends)." buttonLabel="Start free trial" />
          <nav aria-label="Other industries" className="mt-12 flex flex-wrap items-center justify-center gap-2 text-sm text-muted-foreground">
            <span className="mr-2">BookSuite also works for:</span>
            {NICHES.filter((n) => n.slug !== niche.slug).map((n) => (
              <Link key={n.slug} to={`/for/${n.slug}`} className="inline-flex min-h-11 items-center rounded-full border border-border bg-card px-4 font-medium text-foreground transition-colors hover:border-primary/60">
                {n.name}
              </Link>
            ))}
          </nav>
        </Section>
      </main>
      <Footer />
    </div>
  );
};

export default NicheLanding;
