import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/contexts/LocaleContext";
import Section from "./ui/Section";
import TrialLine from "./ui/TrialLine";

export default function FaqAndCta() {
  const { t } = useLocale();
  const faqs = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ q: t(`faq.q${i}`), a: t(`faq.a${i}`) }));

  return (
    <Section className="border-t border-border pb-20 md:pb-24">
      <div className="grid gap-10 lg:grid-cols-[0.72fr_1.28fr] lg:gap-20">
        <div>
          <h2 className="text-[1.75rem] font-semibold tracking-tight text-foreground md:text-[2.5rem]">{t("faq.title")}</h2>
          <p className="mt-5 max-w-[45ch] text-base leading-7 text-muted-foreground">
            {t("faq.sub")} <a className="inline-flex min-h-11 items-center text-primary hover:underline" href="mailto:help@booksuite.online">help@booksuite.online</a>.
          </p>
        </div>
        <div>
          <Accordion type="single" collapsible className="w-full border-t border-border">
            {faqs.map((faq, index) => (
              <AccordionItem key={faq.q} value={`item-${index}`} className="border-border">
                <AccordionTrigger className="min-h-11 gap-6 py-5 text-left text-base font-medium hover:no-underline">
                  {faq.q}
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

      <div className="mt-20 border-t border-border pt-20 text-center md:mt-28 md:pt-24">
        <h2 className="mx-auto max-w-3xl text-3xl font-semibold tracking-tight text-foreground md:text-4xl">{t("cta.title")}</h2>
        <Button asChild size="lg" className="mt-8 h-11 px-7 font-semibold">
          <Link to="/auth?mode=signup">{t("hero.try")}</Link>
        </Button>
        <TrialLine className="mt-4" />
      </div>
    </Section>
  );
}
