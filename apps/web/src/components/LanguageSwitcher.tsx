import { useTranslation } from "react-i18next";
import type { Locale } from "@bringit/shared";
import { Button } from "@/components/ui/button";
import { LANGUAGE_STORAGE_KEY, applyDocumentLocale } from "@/i18n";

type LanguageSwitcherProps = {
  onLocaleChange?: (locale: Locale) => void;
};

export function LanguageSwitcher({ onLocaleChange }: LanguageSwitcherProps) {
  const { t, i18n } = useTranslation();
  const current = i18n.language === "ar" ? "ar" : "en";

  async function switchTo(locale: Locale) {
    await i18n.changeLanguage(locale);
    localStorage.setItem(LANGUAGE_STORAGE_KEY, locale);
    applyDocumentLocale(locale);
    onLocaleChange?.(locale);
  }

  return (
    <div className="flex items-center gap-2" role="group" aria-label={t("language")}>
      <Button
        type="button"
        variant={current === "en" ? "default" : "outline"}
        onClick={() => void switchTo("en")}
      >
        {t("english")}
      </Button>
      <Button
        type="button"
        variant={current === "ar" ? "default" : "outline"}
        onClick={() => void switchTo("ar")}
      >
        {t("arabic")}
      </Button>
    </div>
  );
}
