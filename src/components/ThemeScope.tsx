import { useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";
import { isLightPath } from "@/lib/lightRoutes";

/** The one place that decides light or dark: toggles .theme-light on <html> before paint. */
export default function ThemeScope() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("theme-light", isLightPath(pathname));
  }, [pathname]);
  return null;
}
