import { cn } from "@/lib/utils";

export default function SectionHeading({
  eyebrow,
  title,
  description,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  className?: string;
}) {
  return (
    <div className={cn("max-w-2xl", className)}>
      {eyebrow && <p className="mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-brand-deep">{eyebrow}</p>}
      <h2 className="text-balance-safe text-[1.875rem] font-bold leading-[1.12] tracking-[-0.025em] text-foreground md:text-[2.75rem]">{title}</h2>
      {description && <p className="mt-4 max-w-[60ch] text-base leading-7 text-muted-foreground md:text-lg">{description}</p>}
    </div>
  );
}
