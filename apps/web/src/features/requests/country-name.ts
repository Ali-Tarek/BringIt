import type { Country } from "@bringit/shared";

export function countryName(country: Country, language: string): string {
  return language === "ar" ? country.nameAr : country.nameEn;
}

export function cairoTomorrow(): string {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
  }).format(new Date());
  const [year, month, day] = today.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return next.toISOString().slice(0, 10);
}

export function formatDateOnly(value: string, language: string): string {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(
    new Date(Date.UTC(year, month - 1, day)),
  );
}
