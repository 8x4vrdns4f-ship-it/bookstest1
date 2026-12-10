import { describe, it, expect } from "vitest";
import { isLightPath } from "@/lib/lightRoutes";

describe("isLightPath", () => {
  it("public site and sign-in pages are light", () => {
    for (const p of ["/", "/pricing", "/guides", "/guides/x", "/for/barbers", "/tools/no-show-calculator", "/auth", "/join", "/pending-approval"]) expect(isLightPath(p)).toBe(true);
  });
  it("the 404 page is light", () => expect(isLightPath("/nope/at/all")).toBe(true));
  it("app, booking and kiosk pages stay dark", () => {
    for (const p of ["/dashboard", "/dashboard/insights", "/settings", "/payments", "/payments/return", "/onboarding", "/employee-dashboard", "/admin", "/admin/inbox", "/book/abc", "/book/abc/success", "/embed/abc", "/booking/manage/t", "/my-bookings", "/my-bookings/verify", "/review/t", "/kiosk/BS-1"]) expect(isLightPath(p)).toBe(false);
  });
});
