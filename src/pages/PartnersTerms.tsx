import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import SEO from "@/components/SEO";
import PageHeader from "@/components/landing/ui/PageHeader";

export default function PartnersTerms() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SEO title="Partner terms — BookSuite" description="BookSuite partner programme terms." path="/partners/terms" noIndex />
      <Navbar />
      <main className="flex-1 text-foreground">
        <PageHeader eyebrow="Partners" title="Partner terms and brief" description="Coming soon." />
      </main>
      <Footer />
    </div>
  );
}
