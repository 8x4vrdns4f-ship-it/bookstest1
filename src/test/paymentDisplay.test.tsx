import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import ManageBooking from "@/pages/ManageBooking";
import PortalBookingCard from "@/components/portal/PortalBookingCard";
import type { PortalBooking } from "@/lib/clientPortal";

const mocks = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke: mocks.invoke } } }));
vi.mock("@/components/SEO", () => ({ default: () => null }));
vi.mock("@/components/portal/RescheduleDialog", () => ({ default: () => null }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const fixture = (payment_status: string, amount: number | null): PortalBooking => ({
  id: "booking-test", user_id: "owner-test", service: "Haircut",
  booking_date: "2026-12-10", booking_time: "10:00:00", duration_minutes: 60,
  end_date: null, rental_days: null, party_size: null, client_name: "Test client",
  status: "confirmed", notes: null, deposit_amount: amount, charge_amount: null,
  service_price: null, payment_status, confirmation_code: null,
  review_token: null, review_submitted_at: null, created_at: "2026-12-09",
  business: { business_name: "Test business", currency: "GBP" },
});

async function showBooking(view: "manage" | "portal", booking: PortalBooking) {
  if (view === "portal") {
    render(<PortalBookingCard booking={booking} sessionToken="test-session" onChanged={() => {}} />);
  } else {
    mocks.invoke.mockResolvedValue({ data: { ok: true, booking, business: booking.business }, error: null });
    render(<MemoryRouter initialEntries={["/booking/manage/test-token"]}>
      <Routes><Route path="/booking/manage/:token" element={<ManageBooking />} /></Routes>
    </MemoryRouter>);
    await screen.findByText(booking.client_name);
  }
}

describe.each(["manage", "portal"] as const)("%s recorded-payment display", (view) => {
  it.each(["paid", "refunded", "partially_refunded"])("shows the positive amount for %s", async (status) => {
    await showBooking(view, fixture(status, 10));
    expect(screen.queryByText("£10.00")).not.toBeNull();
  });

  it.each(["unpaid", "pending", "failed", "refund_processing", "unknown"])("never claims an amount was paid for %s", async (status) => {
    await showBooking(view, fixture(status, 10));
    expect(screen.queryByText("£10.00")).toBeNull();
  });

  it.each([0, -10, null])("hides non-positive or missing recorded amounts (%s)", async (amount) => {
    await showBooking(view, fixture("paid", amount));
    expect(screen.queryByText(/£/)).toBeNull();
  });
});

it("preserves the portal charge amount ahead of the deposit amount", async () => {
  await showBooking("portal", { ...fixture("paid", 10), charge_amount: 25 });
  expect(screen.queryByText("£25.00")).not.toBeNull();
  expect(screen.queryByText("£10.00")).toBeNull();
});