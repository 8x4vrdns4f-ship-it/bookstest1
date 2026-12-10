import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import BookingDetailSheet from "@/components/employee/BookingDetailSheet";
import { EmployeeBooking, shiftISO, todayISO } from "@/components/employee/types";

afterEach(cleanup);

const booking: EmployeeBooking = {
  id: "booking-1", booking_date: todayISO(), booking_time: "10:00:00", duration_minutes: 60,
  client_name: "Sam", client_email: null, service: "Haircut", status: "confirmed",
  notes: null, party_size: null, service_price: 25,
};
const renderBooking = (patch: Partial<EmployeeBooking> = {}, currency?: string) => {
  const onStatusChange = vi.fn().mockResolvedValue(undefined);
  const onRunningLate = vi.fn().mockResolvedValue(undefined);
  render(<BookingDetailSheet booking={{ ...booking, booking_date: todayISO(), ...patch }} open
    onOpenChange={() => {}} onStatusChange={onStatusChange} onRunningLate={onRunningLate} currency={currency} />);
  return { onStatusChange, onRunningLate };
};
const expectNoActions = () => {
  for (const name of ["Start", "Mark completed", "Mark no-show", "I'm running late"]) {
    expect(screen.queryByRole("button", { name })).toBeNull();
  }
};

describe("employee booking actions", () => {
  it.each(["cancelled", "cancelled_by_client", "cancel_pending", "refunded"])("hides actions for %s bookings", (status) => {
    renderBooking({ status });
    expect(screen.getByText("This booking was cancelled.")).toBeInTheDocument();
    expectNoActions();
  });

  it("uses declined wording and hides actions for declined bookings", () => {
    renderBooking({ status: "declined" });
    expect(screen.getByText("This booking was declined.")).toBeInTheDocument();
    expectNoActions();
  });

  it("hides actions for a future booking", () => {
    renderBooking({ booking_date: shiftISO(1) });
    expect(screen.getByText("You can update this booking on the day.")).toBeInTheDocument();
    expectNoActions();
  });

  it("shows working status and running-late buttons for today's booking", async () => {
    const { onStatusChange, onRunningLate } = renderBooking();
    for (const name of ["Start", "Mark completed", "Mark no-show", "I'm running late"]) {
      expect(screen.getByRole("button", { name })).toBeEnabled();
    }
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Start" }));
    });
    expect(onStatusChange).toHaveBeenCalledWith("booking-1", "in_progress");
    expect(onRunningLate).not.toHaveBeenCalled();
  });

  it.each([
    ["USD", "US$25.00"], ["EUR", "€25.00"], ["GBP", "£25.00"], ["invalid", "£25.00"],
  ])("formats the service price in %s", (currency, expected) => {
    renderBooking({}, currency);
    expect(screen.getByText(expected)).toBeInTheDocument();
  });

  it("defaults the price to GBP when currency is absent", () => {
    renderBooking();
    expect(screen.getByText("£25.00")).toBeInTheDocument();
  });
});