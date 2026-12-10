import { matchPath } from "react-router-dom";

/** Paths that use the light public-site theme. Everything else stays dark. */
export const LIGHT_ROUTE_PATTERNS = [
  "/", "/pricing", "/privacy", "/terms", "/security", "/about", "/contact", "/cookies",
  "/guides", "/guides/:slug", "/for/:slug", "/tools/no-show-calculator",
  "/auth", "/verify-email", "/reset-password", "/pending-approval", "/join",
];

/** Known app routes that are not on the light list. Any other path is the 404 page, which is light. */
const DARK_ROUTE_PATTERNS = [
  "/dashboard/*", "/settings", "/payments/*", "/onboarding", "/employee-dashboard", "/admin/*",
  "/book/:userId/*", "/embed/:userId", "/booking/manage/:token", "/my-bookings/*", "/review/:token",
  "/kiosk/:companyCode", "/.lovable/oauth/consent",
];

export function isLightPath(pathname: string): boolean {
  if (LIGHT_ROUTE_PATTERNS.some((p) => matchPath({ path: p, end: true }, pathname))) return true;
  if (DARK_ROUTE_PATTERNS.some((p) => matchPath({ path: p, end: true }, pathname))) return false;
  return true; // 404
}
