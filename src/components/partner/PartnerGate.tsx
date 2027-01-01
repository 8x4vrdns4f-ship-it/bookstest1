import type { ReactNode } from "react";
import { usePartnerVisible } from "@/hooks/usePartner";

/** Partner pages look like they don't exist until the programme is switched on. */
export default function PartnerGate({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const { loading, visible } = usePartnerVisible();
  if (loading) {
    return <div className="min-h-[50vh] grid place-items-center text-muted-foreground">Loading…</div>;
  }
  return <>{visible ? children : fallback}</>;
}
