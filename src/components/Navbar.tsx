import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import BrandLogo from "./BrandLogo";
import LanguageSwitcher from "./LanguageSwitcher";
import JoinCompanyDialog from "./JoinCompanyDialog";
import { supabase } from "@/integrations/supabase/client";
import { getDashboardRoute } from "@/lib/routeAfterAuth";
import { useLocale } from "@/contexts/LocaleContext";
import { Button } from "@/components/ui/button";
import Container from "./landing/ui/Container";

const Navbar = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const isHome = location.pathname === "/";
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const { t } = useLocale();

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsLoggedIn(!!session);
    });
    supabase.auth.getSession().then(({ data: { session } }) => setIsLoggedIn(!!session));
    return () => subscription.unsubscribe();
  }, []);

  const handleDashboardClick = async (event: React.MouseEvent) => {
    event.preventDefault();
    if (!isLoggedIn) {
      navigate("/auth?mode=login");
      return;
    }
    const route = await getDashboardRoute();
    navigate(route);
  };

  return (
    <nav className={isHome ? "sticky top-0 z-40 border-b border-border bg-background/85 py-3 backdrop-blur-md" : "py-4 md:py-5"}>
      <Container className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          {!isHome && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => window.history.state?.idx > 0 ? navigate(-1) : navigate("/")}
              className="h-11 w-11 text-muted-foreground hover:text-primary"
              aria-label="Go back"
            >
              <ArrowLeft size={20} />
            </Button>
          )}
          <BrandLogo size="sm" />
        </div>
        <div className="flex shrink-0 items-center gap-1 sm:gap-3">
          <Link to="/pricing" className="inline-flex min-h-11 items-center px-2 text-sm text-muted-foreground transition-colors hover:text-primary">Pricing</Link>
          <Link to="/guides" className="hidden min-h-11 items-center px-2 text-sm text-muted-foreground transition-colors hover:text-primary sm:inline-flex">Guides</Link>
          <JoinCompanyDialog trigger={<span className="hidden min-h-11 items-center px-2 text-sm text-muted-foreground transition-colors hover:text-primary lg:inline-flex">Join your team</span>} />
          <LanguageSwitcher />
          <a
            href={isLoggedIn ? "/dashboard" : "/auth?mode=login"}
            onClick={isLoggedIn ? handleDashboardClick : undefined}
            className={`inline-flex min-h-11 items-center rounded-lg border ${isHome ? "border-input bg-card" : "border-border"} px-3 text-sm font-semibold text-foreground transition-colors hover:border-primary/50 hover:text-primary sm:px-4`}
          >
            {isLoggedIn ? t("nav.dashboard") : t("nav.login")}
          </a>
        </div>
      </Container>
    </nav>
  );
};

export default Navbar;
