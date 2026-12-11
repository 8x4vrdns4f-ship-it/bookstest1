import { useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";
import { isLightPath, isPublicPath } from "@/lib/lightRoutes";

/** The one place that decides light or dark: toggles .theme-light on <html> before paint. */
export default function ThemeScope() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    const light = isLightPath(pathname);
    document.documentElement.classList.toggle("theme-light", light);
    document.documentElement.classList.toggle("theme-public", isPublicPath(pathname));
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", light ? "#ffffff" : "#070c14");
  }, [pathname]);
  return null;
}
