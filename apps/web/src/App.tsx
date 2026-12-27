import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { healthResponseSchema, type Locale } from "@bringit/shared";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { DirectionProvider } from "@/components/ui/direction";
import { directionFor, readStoredLocale } from "@/i18n";

type HealthState = "loading" | "ok" | "down" | "error";

export default function App() {
  const { t } = useTranslation();
  const [locale, setLocale] = useState<Locale>(readStoredLocale);
  const [health, setHealth] = useState<HealthState>("loading");

  useEffect(() => {
    const controller = new AbortController();

    async function loadHealth() {
      try {
        const response = await fetch("/api/health", { signal: controller.signal });
        const body: unknown = await response.json();
        const parsed = healthResponseSchema.safeParse(body);
        if (!response.ok || !parsed.success || parsed.data.db !== "up") {
          setHealth("down");
          return;
        }
        setHealth("ok");
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setHealth("error");
      }
    }

    void loadHealth();
    return () => controller.abort();
  }, []);

  const healthLabel =
    health === "loading"
      ? t("healthLoading")
      : health === "ok"
        ? t("healthOk")
        : health === "down"
          ? t("healthDown")
          : t("healthError");

  return (
    <DirectionProvider direction={directionFor(locale)}>
      <div className="mx-auto flex min-h-svh max-w-3xl flex-col gap-6 px-4 py-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-lg font-semibold">{t("appName")}</p>
          <LanguageSwitcher onLocaleChange={setLocale} />
        </header>
        <main className="flex flex-col gap-3">
          <h1 className="text-3xl font-bold">{t("appName")}</h1>
          <p>{t("tagline")}</p>
          <p className="text-muted-foreground">{t("demoDisclaimer")}</p>
          <section className="rounded-lg border p-4">
            <h2 className="mb-2 font-semibold">{t("health")}</h2>
            <p>{healthLabel}</p>
          </section>
        </main>
      </div>
    </DirectionProvider>
  );
}
