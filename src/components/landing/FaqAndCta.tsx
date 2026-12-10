import { Link } from "react-router-dom";
import { ArrowUpRight, Plus } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/contexts/LocaleContext";
import Section from "./ui/Section";
import TrialLine from "./ui/TrialLine";

export default function FaqAndCta() {
  const { t } = useLocale();
  const faqs = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ q: t(`faq.q${i}`), a: t(`faq.a${i}`) }));

  return (
    <>
    <Section className="bg-secondary">
      <div className="grid gap-10 lg:grid-cols-[0.72fr_1.28fr] lg:gap-20">
        <div>
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-brand-deep">FAQ</p>
          <h2 className="text-balance-safe text-[1.875rem] font-bold leading-[1.12] tracking-[-0.025em] text-foreground md:text-[2.75rem]">{t("faq.title")}</h2>
          <p className="mt-5 max-w-[45ch] text-base leading-7 text-muted-foreground">
            {t("faq.sub")} <a className="inline-flex min-h-11 items-center text-primary hover:underline" href="mailto:help@booksuite.online">help@booksuite.online</a>.
          </p>
        </div>
        <div>
          <Accordion type="single" collapsible className="w-full border-t border-border">
            {faqs.map((faq, index) => (
              <AccordionItem key={faq.q} value={`item-${index}`} className="border-border">
                <AccordionTrigger className="min-h-11 gap-6 py-5 text-left text-base font-semibold hover:no-underline [&>svg:last-child]:hidden">
                  {faq.q}
                  <Plus className="faq-plus h-4 w-4 shrink-0 text-muted-foreground transition-transform" aria-hidden="true" />
                </AccordionTrigger>
                <AccordionContent className="max-w-[65ch] pb-6 pr-8 text-base leading-7 text-muted-foreground">
                  {faq.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
          <div className="mt-5">
            <Link to="/guides" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary hover:underline">
              Read our practical booking guides <ArrowUpRight className="h-4 w-4" strokeWidth={1.5} />
            </Link>
          </div>
        </div>
      </div>

    </Section>
    <Section>
      <div className="relative overflow-hidden rounded-[28px] bg-[#0b1220] px-6 py-16 text-center md:py-24">
        <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-0 h-72 w-[42rem] max-w-full -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/30 blur-3xl" />
        <h2 className="text-balance-safe relative mx-auto max-w-3xl text-3xl font-bold tracking-tight text-white md:text-[2.75rem] md:leading-[1.15]">{t("cta.title")}</h2>
        <Button asChild size="lg" className="relative mt-8 h-12 rounded-xl px-7 font-semibold">
          <Link to="/auth?mode=signup">{t("hero.try")}</Link>
        </Button>
        <TrialLine className="relative mt-4 text-slate-400" />
      </div>
    </Section>
    </>
  );
}
