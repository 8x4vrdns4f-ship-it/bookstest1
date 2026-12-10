import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import PortalBookingCard from "@/components/portal/PortalBookingCard";
import type { PortalBooking } from "@/lib/clientPortal";

const mocks = vi.hoisted(() => ({ preview: vi.fn() }));
vi.mock("@/lib/clientPortal", async (orig) => ({ ...(await orig<object>()), previewPortalCancel: mocks.preview }));
vi.mock("@/components/portal/RescheduleDialog", () => ({ default: () => null }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const booking = {
  id: "b1", user_id: "o1", service: "Haircut", booking_date: "2099-12-10", booking_time: "10:00:00",
  duration_minutes: 60, end_date: null, rental_days: null, party_size: 1, client_name: "C",
  status: "confirmed", notes: null, deposit_amount: 10, charge_amount: null, service_price: null,
  payment_status: "paid", confirmation_code: null, review_token: null, review_submitted_at: null,
  created_at: "2026-12-09", business: { business_name: "Sam's Salon", currency: "GBP" },
} as PortalBooking;

describe("cancel quote failure", () => {
  it("shows the error with Try again, and Try again reloads the quote", async () => {
    mocks.preview.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce({ ok: true, late: false, refund: 10, kept: 0, deposit: 10 });
    render(<PortalBookingCard booking={booking} sessionToken="s" onChanged={() => {}} />);
    expect(screen.getByText(/1 person/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(await screen.findByText(/couldn't check your cancellation terms.*Sam's Salon/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Yes, cancel" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("button", { name: "Yes, cancel" });
    await vi.waitFor(() => expect(screen.queryByText(/couldn't check/)).toBeNull());
    expect(mocks.preview).toHaveBeenCalledTimes(2);
    expect((screen.getByRole("button", { name: "Yes, cancel" }) as HTMLButtonElement).disabled).toBe(false);
  });
});
