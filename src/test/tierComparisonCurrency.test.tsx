import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import TierComparison from "@/components/TierComparison";
import { TIER_LIMITS } from "@/lib/tierLimits";

const { formatPrice } = vi.hoisted(() => ({
  formatPrice: vi.fn((gbp: number) => `$${Math.round(gbp * 1.27).toLocaleString("en-US")}`),
}));
vi.mock("@/contexts/LocaleContext", () => ({ useLocale: () => ({ formatPrice }) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("comparison prices use the page's currency formatter", () => {
  it("formats monthly GBP plan amounts in the selected currency", () => {
    render(<MemoryRouter><TierComparison billing="monthly" embedded /></MemoryRouter>);
    for (const price of ["$32/mo", "$75/mo", "$253/mo"]) expect(screen.getByText(price)).toBeTruthy();
    for (const amount of [25, 59, 199]) expect(formatPrice).toHaveBeenCalledWith(amount);
  });

  it("follows annual billing using yearlyPriceGbp, not a monthly multiplier", () => {
    const original = TIER_LIMITS.silver.yearlyPriceGbp;
    TIER_LIMITS.silver.yearlyPriceGbp = 260;
    try {
      const { rerender } = render(<MemoryRouter><TierComparison billing="monthly" embedded /></MemoryRouter>);
      rerender(<MemoryRouter><TierComparison billing="annual" embedded /></MemoryRouter>);
      for (const price of ["$330/yr", "$749/yr", "$2,527/yr"]) expect(screen.getByText(price)).toBeTruthy();
      for (const amount of [260, 590, 1990]) expect(formatPrice).toHaveBeenCalledWith(amount);
      expect(screen.queryByText("$32/mo")).toBeNull();
    } finally { TIER_LIMITS.silver.yearlyPriceGbp = original; }
  });
});