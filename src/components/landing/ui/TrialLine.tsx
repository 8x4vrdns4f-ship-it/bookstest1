import { cn } from "@/lib/utils";

export default function TrialLine({ className }: { className?: string }) {
  return (
    <p className={cn("text-xs leading-6 text-muted-foreground sm:text-sm", className)}>
      30-day free trial · Card required · Cancel any time · Plans from £25/mo
    </p>
  );
}
