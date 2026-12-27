import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { BrandMark } from "@/components/BrandMark";
import { useAuth } from "@/features/auth/auth-context";

export function AppFooter() {
  const { t } = useTranslation();
  const { user } = useAuth();

  return (
    <footer className="mt-auto border-t border-border bg-card">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="flex flex-col gap-3">
          <Link to="/" className="flex items-center gap-2 font-extrabold">
            <BrandMark className="size-8" />
            <span>{t("appName")}</span>
          </Link>
          <p className="max-w-sm text-sm text-muted-foreground">
            {t("footerTagline")}
          </p>
          <p className="text-sm font-medium text-warm">{t("demoDisclaimer")}</p>
        </div>
        <nav aria-label={t("footerExplore")}>
          <h2 className="mb-3 text-sm font-bold">{t("footerExplore")}</h2>
          <ul className="flex flex-col gap-2 text-sm text-muted-foreground">
            <li>
              <Link className="hover:text-foreground" to="/requests">
                {t("navRequests")}
              </Link>
            </li>
            <li>
              <Link className="hover:text-foreground" to="/#how-it-works">
                {t("navHowItWorks")}
              </Link>
            </li>
            {user ? (
              <li>
                <Link className="hover:text-foreground" to="/wallet">
                  {t("navWallet")}
                </Link>
              </li>
            ) : (
              <li>
                <Link className="hover:text-foreground" to="/login">
                  {t("navLogin")}
                </Link>
              </li>
            )}
          </ul>
        </nav>
        <div>
          <h2 className="mb-3 text-sm font-bold">{t("footerTrust")}</h2>
          <p className="text-sm text-muted-foreground">{t("customsDisclaimer")}</p>
        </div>
      </div>
    </footer>
  );
}
