import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import Pricing from "@/pages/Pricing";
import PaymentsCard from "@/components/dashboard/PaymentsCard";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(), getSession: vi.fn(), assign: vi.fn(), error: vi.fn(), info: vi.fn(), navigate: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: {
    getSession: mocks.getSession,
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
  },
  functions: { invoke: mocks.invoke },
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { payments_terms_accepted_at: "2026-12-10" } }) }) }) }),
} }));
vi.mock("sonner", () => ({ toast: { error: mocks.error, info: mocks.info } }));
vi.mock("react-router-dom", async (original) => ({ ...(await original<object>()), useNavigate: () => mocks.navigate }));
vi.mock("@/contexts/LocaleContext", () => ({ useLocale: () => ({ t: (key: string) => key, formatPrice: String, currency: "GBP" }) }));
vi.mock("@/components/SEO", () => ({ default: () => null }));
vi.mock("@/components/JsonLd", () => ({ default: () => null }));
vi.mock("@/components/Navbar", () => ({ default: () => null }));
vi.mock("@/components/Footer", () => ({ default: () => null }));
vi.mock("@/components/GiftCodeRedeem", () => ({ default: () => null }));
vi.mock("@/components/dashboard/LedgerBalance", () => ({ default: () => null }));
vi.mock("@/lib/connectPayments", () => ({
  getConnectAuthHeaders: async () => ({ Authorization: "test" }),
  getStripeEnvironment: () => "test",
  getConnectErrorMessage: (_error: unknown, fallback: string) => fallback,
}));

const locationDescriptor = Object.getOwnPropertyDescriptor(window, "location");
beforeEach(() => {
  vi.resetAllMocks();
  Object.defineProperty(window, "location", { configurable: true, value: { assign: mocks.assign } });
  mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "owner" } } } });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  if (locationDescriptor) Object.defineProperty(window, "location", locationDescriptor);
});

const subscribe = () => {
  render(<MemoryRouter><Pricing /></MemoryRouter>);
  fireEvent.click(screen.getAllByRole("button", { name: "pricing.get" })[0]);
};
const renderPayments = async () => {
  render(<PaymentsCard userId="owner" />);
  return screen.findByRole("button", { name: "Manage on Stripe" });
};
const ready = { data: { connected: true, charges_enabled: true }, error: null };

describe("Safari payment links", () => {
  it("navigates checkout in the current tab and keeps loading during navigation", async () => {
    mocks.invoke.mockResolvedValue({ data: { url: "https://checkout.stripe.com/test" }, error: null });
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    subscribe();
    await waitFor(() => expect(mocks.assign).toHaveBeenCalledWith("https://checkout.stripe.com/test"));
    expect(mocks.invoke).toHaveBeenCalledWith("create-checkout", { body: { tier: "silver", mode: "paid", billing: "monthly" } });
    expect(screen.getByRole("button", { name: "pricing.loading" })).toBeDisabled();
    expect(open).not.toHaveBeenCalled();
  });

  it("re-enables checkout buttons when restored from the back/forward cache", async () => {
    mocks.invoke.mockResolvedValue({ data: { url: "https://checkout.stripe.com/test" }, error: null });
    subscribe();
    await waitFor(() => expect(mocks.assign).toHaveBeenCalledWith("https://checkout.stripe.com/test"));
    expect(screen.getByRole("button", { name: "pricing.loading" })).toBeDisabled();
    fireEvent(window, new PageTransitionEvent("pageshow", { persisted: false }));
    expect(screen.getByRole("button", { name: "pricing.loading" })).toBeDisabled();
    fireEvent(window, new PageTransitionEvent("pageshow", { persisted: true }));
    for (const button of screen.getAllByRole("button", { name: /pricing\.(get|start_trial)/ })) {
      expect(button).toBeEnabled();
    }
    expect(screen.queryByRole("button", { name: "pricing.loading" })).toBeNull();
  });

  it.each([
    { data: null, error: new Error("private server details") },
    { data: {}, error: null },
  ])("shows a friendly checkout error and releases loading for failure %#", async (response) => {
    mocks.invoke.mockResolvedValue(response);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    subscribe();
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("Couldn't open checkout. Please try again."));
    expect(log).toHaveBeenCalledWith(expect.any(Error));
    expect(mocks.assign).not.toHaveBeenCalled();
    expect(screen.getAllByRole("button", { name: "pricing.get" })[0]).toBeEnabled();
  });

  it("sends signed-out subscribers to signup without starting checkout", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null } });
    subscribe();
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith("/auth?mode=signup"));
    expect(mocks.info).toHaveBeenCalledWith("Please sign up or log in to subscribe");
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("opens the dashboard tab synchronously before the request resolves", async () => {
    let resolveLink: ((response: { data: { url: string }; error: null }) => void) | undefined;
    const pending = new Promise<{ data: { url: string }; error: null }>((resolve) => { resolveLink = resolve; });
    mocks.invoke.mockResolvedValueOnce(ready).mockReturnValueOnce(pending);
    const tab = { location: { href: "" }, opener: window, close: vi.fn() };
    const open = vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
    const button = await renderPayments();
    fireEvent.click(button);
    expect(open).toHaveBeenCalledWith("", "_blank");
    expect(tab.opener).toBeNull();
    expect(tab.location.href).toBe("");
    await waitFor(() => expect(mocks.invoke).toHaveBeenCalledWith("connect-dashboard-link", { body: { environment: "test" }, headers: { Authorization: "test" } }));
    if (!resolveLink) throw new Error("Missing pending link resolver");
    resolveLink({ data: { url: "https://connect.stripe.com/test" }, error: null });
    await waitFor(() => expect(tab.location.href).toBe("https://connect.stripe.com/test"));
    expect(mocks.assign).not.toHaveBeenCalled();
  });

  it("falls back to current-tab navigation when the dashboard popup is blocked", async () => {
    mocks.invoke.mockResolvedValueOnce(ready).mockResolvedValueOnce({ data: { url: "https://connect.stripe.com/test" }, error: null });
    vi.spyOn(window, "open").mockReturnValue(null);
    fireEvent.click(await renderPayments());
    await waitFor(() => expect(mocks.assign).toHaveBeenCalledWith("https://connect.stripe.com/test"));
  });

  it("closes the blank tab and keeps the dashboard error toast on failure", async () => {
    mocks.invoke.mockResolvedValueOnce(ready).mockResolvedValueOnce({ data: null, error: new Error("failed") });
    const tab = { location: { href: "" }, opener: window, close: vi.fn() };
    vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
    fireEvent.click(await renderPayments());
    await waitFor(() => expect(tab.close).toHaveBeenCalledOnce());
    expect(mocks.error).toHaveBeenCalledWith("Could not open Stripe dashboard.");
    expect(mocks.assign).not.toHaveBeenCalled();
  });
});