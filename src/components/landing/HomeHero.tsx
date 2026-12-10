import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useLocale } from "@/contexts/LocaleContext";
import Container from "./ui/Container";
import HeroBookingArt from "./HeroBookingArt";
import filmVideo from "@/assets/booksuite-homepage-film-two-sides.mp4.asset.json";
import filmPoster from "@/assets/booksuite-homepage-film-two-sides-poster.jpg.asset.json";

export default function HomeHero() {
  const [filmOpen, setFilmOpen] = useState(false);
  const { t } = useLocale();

  const headline = t("hero.headline").replaceAll("-", "\u2011");
  const accent = "without the back\u2011and\u2011forth";
  const accentAt = headline.indexOf(accent);
  const trust = ["30-day free trial", "Card required", "Cancel any time", "Plans from £25/mo"];

  return (
    <section id="homepage-hero" className="relative overflow-hidden pb-[72px] pt-10 md:pb-14 md:pt-20">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -right-40 -top-40 h-[640px] w-[640px] rounded-full bg-primary/10 blur-3xl" />
        <div
          className="absolute inset-y-0 right-0 w-2/3 opacity-60"
          style={{
            backgroundImage: "linear-gradient(hsl(var(--border)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--border)) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
            maskImage: "radial-gradient(ellipse at 70% 40%, black 10%, transparent 70%)",
            WebkitMaskImage: "radial-gradient(ellipse at 70% 40%, black 10%, transparent 70%)",
          }}
        />
      </div>
      <Container className="relative grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
        <div className="max-w-[620px]">
          <h1 className="text-balance-safe text-[clamp(2.375rem,5vw,3.625rem)] font-extrabold leading-[1.04] tracking-[-0.035em] text-foreground">
            {accentAt >= 0 ? (
              <>
                {headline.slice(0, accentAt)}
                <span className="text-brand-strong">{accent}</span>
                {headline.slice(accentAt + accent.length)}
              </>
            ) : headline}
          </h1>
          <p className="mt-6 max-w-[55ch] text-base leading-7 text-muted-foreground md:text-lg md:leading-8">
            {t("hero.tagline")}
          </p>
          <div className="mt-8 flex flex-col gap-3 min-[420px]:flex-row">
            <Button asChild size="lg" className="h-12 rounded-xl px-6 font-semibold shadow-[0_8px_24px_-10px_hsl(var(--primary)/0.7)]">
              <Link to="/auth?mode=signup">{t("hero.try")}</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-12 rounded-xl bg-card px-6 font-semibold">
              <Link to="/pricing">{t("hero.pricing")}</Link>
            </Button>
          </div>
          <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
            {trust.map((item) => (
              <li key={item} className="inline-flex items-center gap-1.5">
                <Check className="h-4 w-4 text-brand-deep" strokeWidth={2} aria-hidden="true" />{item}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setFilmOpen(true)}
            className="mt-7 inline-flex min-h-11 items-center gap-3 text-sm font-medium text-foreground transition-opacity hover:opacity-80"
          >
            <span className="grid h-10 w-10 place-items-center rounded-full bg-foreground text-background">
              <Play className="ml-0.5 h-4 w-4" fill="currentColor" strokeWidth={1.5} aria-hidden="true" />
            </span>
            Watch the 64-second film
          </button>
        </div>

        <div className="min-w-0">
          <HeroBookingArt />
        </div>
      </Container>
      <Dialog open={filmOpen} onOpenChange={setFilmOpen}>
        <DialogContent className="max-w-5xl p-2 sm:p-4">
          <DialogTitle className="sr-only">BookSuite film</DialogTitle>
          {filmOpen && (
            <video
              className="aspect-video w-full rounded-lg"
              src={filmVideo.url}
              poster={filmPoster.url}
              controls
              autoPlay
              playsInline
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
