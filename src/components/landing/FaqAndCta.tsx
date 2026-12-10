import { useLocale } from "@/contexts/LocaleContext";
import Section from "./ui/Section";
import CtaCard from "./ui/CtaCard";
import HomeFaq from "./HomeFaq";

export default function FaqAndCta() {
  const { t } = useLocale();

  return (
    <>
    <HomeFaq />
    <Section>
      <CtaCard title={t("cta.title")} />
    </Section>
    </>
  );
}
