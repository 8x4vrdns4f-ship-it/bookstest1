import { describe, it, expect } from "vitest";
import { isLightPath, isPublicPath } from "@/lib/lightRoutes";

describe("isLightPath", () => {
  it("public site and sign-in pages are light", () => {
    for (const p of ["/", "/pricing", "/guides", "/guides/x", "/for/barbers", "/tools/no-show-calculator", "/auth", "/join", "/pending-approval"]) expect(isLightPath(p)).toBe(true);
  });
  it("the 404 page is light", () => expect(isLightPath("/nope/at/all")).toBe(true));
  it("app and client pages are light but not public", () => {
    for (const p of ["/dashboard", "/dashboard/insights", "/settings", "/payments", "/payments/return", "/onboarding", "/employee-dashboard", "/admin", "/admin/inbox", "/booking/manage/t", "/my-bookings", "/my-bookings/verify", "/review/t", "/partners/dashboard", "/admin/partners", "/dashboard/refer"]) {
      expect(isLightPath(p)).toBe(true);
      expect(isPublicPath(p)).toBe(false);
    }
  });
  it("public pages and 404 get the public class", () => {
    for (const p of ["/", "/pricing", "/auth", "/nope/at/all"]) expect(isPublicPath(p)).toBe(true);
  });
  it("booking widget and kiosk stay dark", () => {
    for (const p of ["/book/abc", "/book/abc/success", "/embed/abc", "/kiosk/BS-1"]) expect(isLightPath(p)).toBe(false);
  });
});
