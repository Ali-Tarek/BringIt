import { useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { Menu, X } from "lucide-react";
import type { Locale } from "@bringit/shared";
import { BrandMark } from "@/components/BrandMark";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";

type AppHeaderProps = {
  onLocaleChange: (locale: Locale) => void;
};

function navClass({ isActive }: { isActive: boolean }): string {
  return `rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
    isActive
      ? "bg-secondary text-secondary-foreground"
      : "text-muted-foreground hover:bg-muted hover:text-foreground"
  }`;
}

export function AppHeader({ onLocaleChange }: AppHeaderProps) {
  const { t } = useTranslation();
  const { user, loading, logout } = useAuth();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const howActive = location.pathname === "/" && location.hash === "#how-it-works";

  const links = [
    { to: "/requests", label: t("navRequests") },
    ...(user
      ? [
          { to: "/chat", label: t("navChat") },
          { to: "/orders", label: t("navOrders") },
          { to: "/wallet", label: t("navWallet") },
        ]
      : []),
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-card/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2 font-extrabold">
            <BrandMark className="size-9" />
            <span className="text-lg">{t("appName")}</span>
          </Link>
          <nav
            className="hidden items-center gap-1 md:flex"
            aria-label={t("navMain")}
          >
            {links.map((link) => (
              <NavLink key={link.to} to={link.to} className={navClass}>
                {link.label}
              </NavLink>
            ))}
            <Link
              to="/#how-it-works"
              className={navClass({ isActive: howActive })}
            >
              {t("navHowItWorks")}
            </Link>
            {user ? (
              <NavLink to="/verification" className={navClass}>
                {t("navVerification")}
              </NavLink>
            ) : null}
            {user?.isAdmin ? (
              <>
                <NavLink to="/admin/verifications" className={navClass}>
                  {t("navAdminVerifications")}
                </NavLink>
                <NavLink to="/admin/disputes" className={navClass}>
                  {t("navAdminDisputes")}
                </NavLink>
                <NavLink to="/admin/withdrawals" className={navClass}>
                  {t("navAdminWithdrawals")}
                </NavLink>
              </>
            ) : null}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <LanguageSwitcher onLocaleChange={onLocaleChange} />
          <div className="hidden items-center gap-2 md:flex">
            {loading ? null : user ? (
              <>
                <span className="max-w-36 truncate text-sm text-muted-foreground">
                  {user.name}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void logout()}
                >
                  {t("navLogout")}
                </Button>
              </>
            ) : (
              <>
                <Link
                  className="px-2 text-sm font-medium text-muted-foreground hover:text-foreground"
                  to="/login"
                >
                  {t("navLogin")}
                </Link>
                <Link to="/register">
                  <Button type="button">{t("navRegister")}</Button>
                </Link>
              </>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="md:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            aria-label={menuOpen ? t("menuClose") : t("menuOpen")}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X /> : <Menu />}
          </Button>
        </div>
      </div>

      {menuOpen ? (
        <div
          id="mobile-nav"
          className="border-t border-border bg-card px-4 py-3 md:hidden"
        >
          <nav className="flex flex-col gap-1" aria-label={t("navMain")}>
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={navClass}
                onClick={() => setMenuOpen(false)}
              >
                {link.label}
              </NavLink>
            ))}
            <Link
              to="/#how-it-works"
              className={navClass({ isActive: howActive })}
              onClick={() => setMenuOpen(false)}
            >
              {t("navHowItWorks")}
            </Link>
            {user ? (
              <>
                <NavLink
                  to="/verification"
                  className={navClass}
                  onClick={() => setMenuOpen(false)}
                >
                  {t("navVerification")}
                </NavLink>
                {user.isAdmin ? (
                  <>
                    <NavLink
                      to="/admin/verifications"
                      className={navClass}
                      onClick={() => setMenuOpen(false)}
                    >
                      {t("navAdminVerifications")}
                    </NavLink>
                    <NavLink
                      to="/admin/disputes"
                      className={navClass}
                      onClick={() => setMenuOpen(false)}
                    >
                      {t("navAdminDisputes")}
                    </NavLink>
                    <NavLink
                      to="/admin/withdrawals"
                      className={navClass}
                      onClick={() => setMenuOpen(false)}
                    >
                      {t("navAdminWithdrawals")}
                    </NavLink>
                  </>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  className="mt-2"
                  onClick={() => {
                    setMenuOpen(false);
                    void logout();
                  }}
                >
                  {t("navLogout")}
                </Button>
              </>
            ) : (
              <div className="mt-2 flex flex-col gap-2">
                <Link to="/login" onClick={() => setMenuOpen(false)}>
                  <Button type="button" variant="outline" className="w-full">
                    {t("navLogin")}
                  </Button>
                </Link>
                <Link to="/register" onClick={() => setMenuOpen(false)}>
                  <Button type="button" className="w-full">
                    {t("navRegister")}
                  </Button>
                </Link>
              </div>
            )}
          </nav>
        </div>
      ) : null}
    </header>
  );
}
