import { Instagram, Youtube, Music2 } from "lucide-react";
import { Link } from "react-router-dom";
import BrandLogo from "./BrandLogo";
import JoinCompanyDialog from "./JoinCompanyDialog";
import { useLocale } from "@/contexts/LocaleContext";
import { NICHES } from "@/lib/niches";

const socials = [
  { Icon: Instagram, href: "https://www.instagram.com/booksuite.online", label: "Instagram" },
  { Icon: Youtube, href: "https://youtube.com/@booksuite.online", label: "YouTube" },
  { Icon: Music2, href: "https://www.tiktok.com/@booksuite", label: "TikTok" },
];

const Footer = () => {
  const { t } = useLocale();
  return (
    <footer className="border-t border-border px-6 md:px-12 py-10 mt-12">
      <div className="flex flex-col md:flex-row items-center justify-between gap-6">
        <BrandLogo size="sm" />
        <nav className="flex flex-wrap items-center justify-center gap-x-5 gap-y-0 md:gap-5 text-sm text-muted-foreground">
          <Link to="/pricing" className="inline-flex items-center min-h-11 md:min-h-0 hover:text-primary transition-colors">Pricing</Link>
          <Link to="/tools/no-show-calculator" className="inline-flex items-center min-h-11 md:min-h-0 hover:text-primary transition-colors">No-show calculator</Link>
          <Link to="/guides" className="inline-flex items-center min-h-11 md:min-h-0 hover:text-primary transition-colors">Guides</Link>
          <JoinCompanyDialog trigger={<span className="inline-flex items-center min-h-11 md:min-h-0 hover:text-primary transition-colors">Join your team</span>} />
          <Link to="/about" className="inline-flex items-center min-h-11 md:min-h-0 hover:text-primary transition-colors">About</Link>
          <Link to="/contact" className="inline-flex items-center min-h-11 md:min-h-0 hover:text-primary transition-colors">Contact</Link>
          <Link to="/privacy" className="inline-flex items-center min-h-11 md:min-h-0 hover:text-primary transition-colors">Privacy</Link>
          <Link to="/terms" className="inline-flex items-center min-h-11 md:min-h-0 hover:text-primary transition-colors">Terms</Link>
          <Link to="/cookies" className="inline-flex items-center min-h-11 md:min-h-0 hover:text-primary transition-colors">Cookies</Link>
          <Link to="/security" className="inline-flex items-center min-h-11 md:min-h-0 hover:text-primary transition-colors">Security</Link>
          <a href="mailto:help@booksuite.online" className="inline-flex items-center min-h-11 md:min-h-0 hover:text-primary transition-colors">Support</a>
        </nav>

        <div className="flex items-center gap-5">
          {socials.map(({ Icon, href, label }) => (
            <a
              key={label}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={label}
              className="inline-flex items-center justify-center min-h-11 min-w-11 md:min-h-0 md:min-w-0 text-muted-foreground hover:text-primary transition-colors"
            >
              <Icon size={20} />
            </a>
          ))}
        </div>
      </div>
      <nav aria-label="Industries" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-0 md:gap-y-2 text-xs text-muted-foreground mt-8">
        <span className="font-semibold text-foreground">Built for:</span>
        {NICHES.map((n) => (
          <Link key={n.slug} to={`/for/${n.slug}`} className="inline-flex items-center min-h-11 md:min-h-0 hover:text-primary transition-colors">{n.name}</Link>
        ))}
      </nav>
      <p className="text-center text-muted-foreground text-xs mt-6">
        © {new Date().getFullYear()} BookSuite. {t("footer.rights")}
      </p>
    </footer>
  );
};

export default Footer;
