import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import PageHeader from "@/components/landing/ui/PageHeader";
import Container from "@/components/landing/ui/Container";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import SEO from "@/components/SEO";
import JsonLd from "@/components/JsonLd";
import { GUIDES } from "@/components/landing/GuidesSection";

const breadcrumbLd = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: "https://booksuite.online/" },
    { "@type": "ListItem", position: 2, name: "Guides", item: "https://booksuite.online/guides" },
  ],
};

const Guides = () => {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SEO
        title="Guides for booking-based businesses — BookSuite"
        description="Short, practical guides on taking deposits, cutting no-shows and choosing booking software for your service business."
        path="/guides"
      />
      <JsonLd data={breadcrumbLd} />
      <Navbar />
      <main className="flex-1">
        <PageHeader
          eyebrow="Guides"
          title="Guides for growing a booking-based business"
          description={<>Short, practical guides on running a service business, from taking deposits to cutting no-shows to embedding a booking widget on your own site.</>}
        />
        <Container className="py-14 md:py-20">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {GUIDES.map((g) => (
              <Link key={g.slug} to={`/guides/${g.slug}`} className="lp-card group flex flex-col p-6 transition-colors hover:border-primary/50">
                <p className="mb-3 text-xs text-muted-foreground">{g.readTime}</p>
                <h2 className="mb-3 text-lg font-semibold leading-snug text-foreground transition-colors group-hover:text-brand-deep">{g.title}</h2>
                <p className="mb-5 flex-1 text-sm leading-6 text-muted-foreground">{g.excerpt}</p>
                <span className="inline-flex items-center gap-1 text-sm font-medium text-brand-deep">
                  Read guide <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>

          <div className="mt-10 flex flex-col gap-2 text-sm sm:flex-row sm:gap-6">
            <Link to="/pricing" className="inline-flex min-h-11 items-center font-medium text-brand-deep underline underline-offset-4">See pricing</Link>
            <Link to="/for/barbers" className="inline-flex min-h-11 items-center font-medium text-brand-deep underline underline-offset-4">See BookSuite for barbers</Link>
          </div>
        </Container>
      </main>
      <Footer />
    </div>
  );
};

export default Guides;
