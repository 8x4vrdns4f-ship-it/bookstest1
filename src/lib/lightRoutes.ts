import { matchPath } from "react-router-dom";

/** Paths that use the light public-site theme. Everything else stays dark. */
export const LIGHT_ROUTE_PATTERNS = [
  "/", "/pricing", "/privacy", "/terms", "/security", "/about", "/contact", "/cookies",
  "/guides", "/guides/:slug", "/for/:slug", "/tools/no-show-calculator",
  "/auth", "/verify-email", "/reset-password", "/pending-approval", "/join",
  "/partners", "/partners/terms",
];

/** Logged-in app and client pages: light, but without the public-site phone rules. */
export const LIGHT_APP_ROUTE_PATTERNS = [
  "/dashboard/*", "/settings", "/payments/*", "/onboarding", "/employee-dashboard", "/admin/*",
  "/booking/manage/:token", "/my-bookings/*", "/review/:token", "/partners/dashboard",
];

/** Stay dark: booking widget (business picks its colours), kiosk, OAuth consent. */
const DARK_ROUTE_PATTERNS = ["/book/:userId/*", "/embed/:userId", "/kiosk/:companyCode", "/.lovable/oauth/consent"];

const hit = (list: string[], pathname: string) => list.some((p) => matchPath({ path: p, end: true }, pathname));

/** Public site pages, including the 404 page (any unknown path). */
export function isPublicPath(pathname: string): boolean {
  if (hit(LIGHT_ROUTE_PATTERNS, pathname)) return true;
  return !hit(LIGHT_APP_ROUTE_PATTERNS, pathname) && !hit(DARK_ROUTE_PATTERNS, pathname);
}

export function isLightPath(pathname: string): boolean {
  return isPublicPath(pathname) || hit(LIGHT_APP_ROUTE_PATTERNS, pathname);
}
