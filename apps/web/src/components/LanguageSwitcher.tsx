import { useTranslation } from "react-i18next";
import type { Locale } from "@bringit/shared";
import { LANGUAGE_STORAGE_KEY, applyDocumentLocale } from "@/i18n";
import { useAuth } from "@/features/auth/auth-context";

type LanguageSwitcherProps = {
  onLocaleChange?: (locale: Locale) => void;
};

export function LanguageSwitcher({ onLocaleChange }: LanguageSwitcherProps) {
  const { t, i18n } = useTranslation();
  const { saveLocale } = useAuth();
  const current = i18n.language === "ar" ? "ar" : "en";

  async function switchTo(locale: Locale) {
    await i18n.changeLanguage(locale);
    localStorage.setItem(LANGUAGE_STORAGE_KEY, locale);
    applyDocumentLocale(locale);
    onLocaleChange?.(locale);
    try {
      await saveLocale(locale);
    } catch {
      // Keep the local choice even if the session is gone.
    }
  }

  return (
    <div
      className="inline-flex rounded-full border border-border bg-muted p-0.5"
      role="group"
      aria-label={t("language")}
    >
      <button
        type="button"
        className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
          current === "en"
            ? "bg-card text-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        }`}
        aria-label={t("english")}
        aria-pressed={current === "en"}
        onClick={() => void switchTo("en")}
      >
        <span className="sm:hidden">{t("englishShort")}</span>
        <span className="hidden sm:inline">{t("english")}</span>
      </button>
      <button
        type="button"
        className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
          current === "ar"
            ? "bg-card text-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground"
        }`}
        aria-label={t("arabic")}
        aria-pressed={current === "ar"}
        onClick={() => void switchTo("ar")}
      >
        <span className="sm:hidden">{t("arabicShort")}</span>
        <span className="hidden sm:inline">{t("arabic")}</span>
      </button>
    </div>
  );
}
