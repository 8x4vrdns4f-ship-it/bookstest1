import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export default function BrowserFrame({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-2xl border border-border bg-card/40", className)}>
      <div className="flex h-11 items-center gap-1.5 border-b border-border px-4" aria-hidden="true">
        <span className="h-2 w-2 rounded-full bg-muted-foreground/30" />
        <span className="h-2 w-2 rounded-full bg-muted-foreground/30" />
        <span className="h-2 w-2 rounded-full bg-muted-foreground/30" />
        <span className="ml-3 truncate text-[11px] text-muted-foreground">{label}</span>
      </div>
      {children}
    </div>
  );
}
