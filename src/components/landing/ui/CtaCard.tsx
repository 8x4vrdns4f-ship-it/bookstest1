import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/contexts/LocaleContext";
import TrialLine from "./TrialLine";

/** Navy closing call-to-action card used at the end of light pages. */
export default function CtaCard({ title, note, buttonLabel, to = "/auth?mode=signup" }: { title: string; note?: string; buttonLabel?: string; to?: string }) {
  const { t } = useLocale();
  return (
    <div className="relative overflow-hidden rounded-[28px] bg-ink px-6 py-16 text-center md:py-24">
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-0 h-72 w-[42rem] max-w-full -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/30 blur-3xl" />
      {/* note replaces the standard trial line when a page has its own wording */}
      <h2 className="text-balance-safe relative mx-auto max-w-3xl text-3xl font-bold tracking-tight text-ink-foreground md:text-[2.75rem] md:leading-[1.15]">{title}</h2>
      <Button asChild size="lg" className="relative mt-8 h-12 rounded-xl px-7 font-semibold">
        <Link to={to}>{buttonLabel ?? t("hero.try")}</Link>
      </Button>
      {note ? <p className="relative mx-auto mt-4 max-w-xl text-sm leading-6 text-ink-muted">{note}</p> : <TrialLine className="relative mt-4 text-ink-muted" />}
    </div>
  );
}
