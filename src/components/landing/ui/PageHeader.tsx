import type { ReactNode } from "react";
import Container from "./Container";

/** Simple light page header: deep-blue eyebrow, title, one line. */
export default function PageHeader({ eyebrow, title, description, children }: { eyebrow?: string; title: ReactNode; description?: ReactNode; children?: ReactNode }) {
  return (
    <header className="border-b border-border bg-secondary">
      <Container className="py-14 md:py-20">
        {eyebrow && <p className="mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-brand-deep">{eyebrow}</p>}
        <h1 className="text-balance-safe max-w-3xl text-[2rem] font-extrabold leading-[1.1] tracking-[-0.03em] text-foreground md:text-5xl">{title}</h1>
        {description && <p className="mt-4 max-w-[60ch] text-base leading-7 text-muted-foreground md:text-lg">{description}</p>}
        {children}
      </Container>
    </header>
  );
}
