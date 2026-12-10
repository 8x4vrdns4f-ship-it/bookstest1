import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import Container from "./ui/Container";

/** The real server count controls whether the founding offer is shown. */
const FoundingOfferBanner = () => {
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    supabase.rpc("get_founding_spots_remaining").then(({ data, error }) => {
      if (!error && typeof data === "number") setRemaining(data);
    });
  }, []);

  if (remaining === null || remaining <= 0) return null;

  return (
    <div className="border-b border-border bg-accent">
      <Container className="flex flex-nowrap items-center justify-between gap-3 py-2 text-xs">
        <p className="truncate text-muted-foreground" title="Founding member offer: The first 100 businesses keep their launch price for as long as they stay subscribed.">
          <strong className="font-medium text-foreground">Founding member offer:</strong> The first 100 businesses keep their launch price while subscribed.{" "}
          {remaining < 100 && <span>Only {remaining} of 100 spots left.</span>}
        </p>
        <Link to="/auth?mode=signup&ref=founding-banner" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 font-medium text-brand-deep hover:underline md:min-h-8">
          Claim your spot <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
        </Link>
      </Container>
    </div>
  );
};

export default FoundingOfferBanner;
