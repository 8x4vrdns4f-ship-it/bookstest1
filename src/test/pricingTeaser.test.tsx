import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import PricingTeaser from "@/components/landing/PricingTeaser";
import { TIER_LIMITS } from "@/lib/tierLimits";

afterEach(cleanup);

const renderTeaser = () =>
  render(
    <MemoryRouter>
      <PricingTeaser />
    </MemoryRouter>,
  );

describe("pricing teaser reads TIER_LIMITS", () => {
  it("shows each plan's monthly price and allowance", () => {
    renderTeaser();
    expect(screen.getByText("£25")).toBeTruthy();
    expect(screen.getByText("£59")).toBeTruthy();
    expect(screen.getByText("£199")).toBeTruthy();
    expect(screen.getByText("Up to 100 bookings/mo")).toBeTruthy();
    expect(screen.getByText("Up to 500 bookings/mo")).toBeTruthy();
    expect(screen.getByText("Unlimited bookings")).toBeTruthy();
    expect(screen.getByText("3 staff members")).toBeTruthy();
    expect(screen.getByText("Up to 10 staff members")).toBeTruthy();
    expect(screen.getByText("Unlimited staff members")).toBeTruthy();
  });

  it("shows the yearly price from TIER_LIMITS when annual is picked", () => {
    renderTeaser();
    fireEvent.click(screen.getByRole("button", { name: /annual/i }));
    expect(screen.getByText("£250")).toBeTruthy();
    expect(screen.getByText("£590")).toBeTruthy();
    expect(screen.getByText("£1,990")).toBeTruthy();
  });

  it("follows TIER_LIMITS instead of hard-coded numbers", () => {
    const silver = TIER_LIMITS.silver;
    const original = { price: silver.monthlyPriceGbp, staff: silver.staff, bookings: silver.bookingsPerMonth };
    silver.monthlyPriceGbp = 33;
    silver.staff = 4;
    silver.bookingsPerMonth = 120;
    try {
      renderTeaser();
      expect(screen.getByText("£33")).toBeTruthy();
      expect(screen.getByText("4 staff members")).toBeTruthy();
      expect(screen.getByText("Up to 120 bookings/mo")).toBeTruthy();
      expect(screen.queryByText("£25")).toBeNull();
    } finally {
      silver.monthlyPriceGbp = original.price;
      silver.staff = original.staff;
      silver.bookingsPerMonth = original.bookings;
    }
  });
});
