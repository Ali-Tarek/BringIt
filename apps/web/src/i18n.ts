import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { localeSchema, type Locale } from "@bringit/shared";
import ar from "./locales/ar.json";
import en from "./locales/en.json";

export const LANGUAGE_STORAGE_KEY = "bringit.locale";

export function isLocale(value: string | null): value is Locale {
  return localeSchema.safeParse(value).success;
}

export function directionFor(locale: Locale): "ltr" | "rtl" {
  return locale === "ar" ? "rtl" : "ltr";
}

export function applyDocumentLocale(locale: Locale): void {
  document.documentElement.lang = locale;
  document.documentElement.dir = directionFor(locale);
}

export function readStoredLocale(): Locale {
  const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
  return isLocale(stored) ? stored : "en";
}

const initialLocale = typeof localStorage === "undefined" ? "en" : readStoredLocale();

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ar: { translation: ar },
  },
  lng: initialLocale,
  fallbackLng: "en",
  interpolation: {
    escapeValue: false,
  },
});

if (typeof document !== "undefined") {
  applyDocumentLocale(initialLocale);
}

export default i18n;
