import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useLocale } from "@/contexts/LocaleContext";
import Container from "./ui/Container";
import BrowserFrame from "./ui/BrowserFrame";
import TrialLine from "./ui/TrialLine";
import loopVideo from "@/assets/booksuite-homepage-loop-web.mp4.asset.json";
import loopPoster from "@/assets/booksuite-homepage-loop-poster.jpg.asset.json";
import filmVideo from "@/assets/booksuite-homepage-film-two-sides.mp4.asset.json";
import filmPoster from "@/assets/booksuite-homepage-film-two-sides-poster.jpg.asset.json";

export default function HomeHero() {
  const [filmOpen, setFilmOpen] = useState(false);
  const loopRef = useRef<HTMLVideoElement>(null);
  const { t } = useLocale();

  useEffect(() => {
    const video = loopRef.current;
    if (!video) return;
    video.muted = true;
    video.defaultMuted = true;
    video.setAttribute("muted", "");
    const tryPlay = () => video.play()?.catch(() => {});
    tryPlay();
    video.addEventListener("loadeddata", tryPlay);
    return () => video.removeEventListener("loadeddata", tryPlay);
  }, []);

  return (
    <section id="homepage-hero" className="pb-20 pt-10 md:pb-28 md:pt-20">
      <Container className="grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
        <div className="max-w-[620px]">
          <h1 className="max-w-[14ch] text-[clamp(2.5rem,5vw,4rem)] font-semibold leading-[1.04] tracking-[-0.035em] text-foreground">
            {t("hero.headline").replaceAll("-", "\u2011")}
          </h1>
          <p className="mt-6 max-w-[55ch] text-base leading-7 text-muted-foreground md:text-lg md:leading-8">
            {t("hero.tagline")}
          </p>
          <div className="mt-8 flex flex-col gap-3 min-[420px]:flex-row">
            <Button asChild size="lg" className="h-11 px-6 font-semibold">
              <Link to="/auth?mode=signup">{t("hero.try")}</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-11 px-6">
              <Link to="/pricing">{t("hero.pricing")}</Link>
            </Button>
          </div>
          <TrialLine className="mt-4" />
        </div>

        <div className="min-w-0">
          <BrowserFrame label="BookSuite product tour" className="shadow-[0_24px_70px_-40px_hsl(var(--primary)/0.3)]">
            <button
              type="button"
              onClick={() => setFilmOpen(true)}
              aria-label="Watch the 64-second BookSuite film"
              className="group relative block w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <video
                ref={loopRef}
                className="aspect-video w-full bg-secondary object-cover"
                src={loopVideo.url}
                poster={loopPoster.url}
                autoPlay
                muted
                loop
                playsInline
                preload="metadata"
                aria-label="A client requests a time, the owner accepts, the deposit is charged and the client is emailed"
              />
              <span className="absolute inset-0 grid place-items-center bg-background/0 transition-colors group-hover:bg-background/10">
                <span className="grid h-12 w-12 place-items-center rounded-full border border-border bg-background/85 text-foreground backdrop-blur-sm">
                  <Play className="ml-0.5 h-5 w-5" fill="currentColor" strokeWidth={1.5} />
                </span>
              </span>
            </button>
          </BrowserFrame>
          <button
            type="button"
            onClick={() => setFilmOpen(true)}
            className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <Play className="h-4 w-4" strokeWidth={1.5} /> Watch the 64-second film
          </button>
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
