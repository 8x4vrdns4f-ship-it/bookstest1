import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WaitlistDialog from "@/components/booking/WaitlistDialog";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), invoke: vi.fn(), toast: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: mocks.rpc, functions: { invoke: mocks.invoke } } }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock("@/components/ui/date-time-fields", () => ({
  DateField: (props: any) => <input {...props} />,
  TimeField: (props: any) => <input {...props} />,
  NumberField: (props: any) => <input {...props} />,
}));

beforeEach(() => {
  vi.spyOn(Date, "now").mockReturnValue(new Date("2026-12-09T12:00:00").getTime());
  mocks.rpc.mockResolvedValue({ error: null });
  mocks.invoke.mockResolvedValue({ error: null });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });

function openForm() {
  render(<WaitlistDialog userId="test-owner" businessName="Test salon" />);
  fireEvent.click(screen.getByRole("button", { name: "Join the waitlist" }));
}

function fillValidForm() {
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Sam" } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "sam@example.com" } });
  fireEvent.change(screen.getByLabelText("Preferred date"), { target: { value: "2099-12-10" } });
}

describe("waitlist validation before the join RPC", () => {
  it.each(["", "   "])("rejects a missing name (%s)", (name) => {
    openForm(); fillValidForm();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: name } });
    fireEvent.click(screen.getByRole("button", { name: "Join waitlist" }));
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it.each(["", "sam", "sam@", "sam@example", "sam @example.com"])("rejects an invalid email (%s)", (email) => {
    openForm(); fillValidForm();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
    fireEvent.click(screen.getByRole("button", { name: "Join waitlist" }));
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("requires a date", () => {
    openForm(); fillValidForm();
    fireEvent.change(screen.getByLabelText("Preferred date"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Join waitlist" }));
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("rejects a past date", () => {
    openForm(); fillValidForm();
    fireEvent.change(screen.getByLabelText("Preferred date"), { target: { value: "2000-12-08" } });
    fireEvent.click(screen.getByRole("button", { name: "Join waitlist" }));
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it.each(["09:00", "10:00"])("rejects To at or before From (%s)", (end) => {
    openForm(); fillValidForm();
    fireEvent.change(screen.getByLabelText("From (optional)"), { target: { value: "10:00" } });
    fireEvent.change(screen.getByLabelText("To (optional)"), { target: { value: end } });
    fireEvent.click(screen.getByRole("button", { name: "Join waitlist" }));
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("joins with valid details and optional fields empty", async () => {
    openForm(); fillValidForm();
    fireEvent.click(screen.getByRole("button", { name: "Join waitlist" }));
    await waitFor(() => expect(mocks.invoke).toHaveBeenCalled());
    expect(mocks.rpc).toHaveBeenCalledWith("join_waitlist", expect.objectContaining({
      p_client_name: "Sam", p_client_email: "sam@example.com", p_preferred_date: "2099-12-10",
      p_preferred_time_start: null, p_preferred_time_end: null, p_party_size: null,
    }));
  });

  it("does not send a confirmation when the join fails", async () => {
    mocks.rpc.mockResolvedValue({ error: { message: "Private failure detail" } });
    vi.spyOn(console, "error").mockImplementation(() => {});
    openForm(); fillValidForm();
    fireEvent.click(screen.getByRole("button", { name: "Join waitlist" }));
    await waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(mocks.invoke).not.toHaveBeenCalled();
    expect(JSON.stringify(mocks.toast.mock.calls)).not.toContain("Private failure detail");
  });
});