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
      {eyebrow && <p className="mb-4 text-xs font-semibold uppercase tracking-[0.16em] text-primary">{eyebrow}</p>}
      <h2 className="text-[1.75rem] font-semibold leading-[1.15] tracking-tight text-foreground md:text-[2.5rem]">{title}</h2>
      {description && <p className="mt-5 max-w-[65ch] text-base leading-7 text-muted-foreground md:text-lg">{description}</p>}
    </div>
  );
}
