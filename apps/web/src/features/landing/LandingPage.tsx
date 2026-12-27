import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import {
  BadgeCheck,
  Handshake,
  KeyRound,
  Scale,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { RequestCard } from "@/components/RequestCard";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";
import { countryName } from "@/features/requests/country-name";
import { ApiError, listCountries, listRequests } from "@/lib/api";

const DEMO_PASSWORD = "DemoPass123!";

export function LandingPage() {
  const { t, i18n } = useTranslation();
  const { user, loading, login } = useAuth();
  const location = useLocation();
  const [demoError, setDemoError] = useState<string | null>(null);
  const [demoBusy, setDemoBusy] = useState<string | null>(null);

  const countriesQuery = useQuery({
    queryKey: ["countries"],
    queryFn: listCountries,
  });
  const requestsQuery = useQuery({
    queryKey: ["requests", "recent"],
    queryFn: () => listRequests({ page: 1, pageSize: 3 }),
  });

  const countriesByCode = useMemo(() => {
    return new Map(
      (countriesQuery.data ?? []).map((country) => [country.code, country]),
    );
  }, [countriesQuery.data]);

  const recent = requestsQuery.data?.requests ?? [];

  useEffect(() => {
    if (location.hash !== "#how-it-works") {
      return;
    }
    document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth" });
  }, [location.hash]);

  async function loginDemo(email: string) {
    setDemoBusy(email);
    setDemoError(null);
    try {
      await login(email, DEMO_PASSWORD);
    } catch (error) {
      setDemoError(error instanceof ApiError ? error.code : "UNKNOWN");
    } finally {
      setDemoBusy(null);
    }
  }

  const needSteps = [
    { title: t("landingNeedStep1Title"), body: t("landingNeedStep1Body") },
    { title: t("landingNeedStep2Title"), body: t("landingNeedStep2Body") },
    { title: t("landingNeedStep3Title"), body: t("landingNeedStep3Body") },
  ];
  const travelSteps = [
    { title: t("landingTravelStep1Title"), body: t("landingTravelStep1Body") },
    { title: t("landingTravelStep2Title"), body: t("landingTravelStep2Body") },
    { title: t("landingTravelStep3Title"), body: t("landingTravelStep3Body") },
  ];
  const trustItems = [
    {
      icon: Wallet,
      title: t("landingTrustHoldTitle"),
      body: t("landingTrustHoldBody"),
    },
    {
      icon: BadgeCheck,
      title: t("landingTrustIdTitle"),
      body: t("landingTrustIdBody"),
    },
    {
      icon: KeyRound,
      title: t("landingTrustCodeTitle"),
      body: t("landingTrustCodeBody"),
    },
    {
      icon: Scale,
      title: t("landingTrustDisputeTitle"),
      body: t("landingTrustDisputeBody"),
    },
    {
      icon: Handshake,
      title: t("landingTrustFeeTitle"),
      body: t("landingTrustFeeBody"),
    },
    {
      icon: ShieldCheck,
      title: t("landingTrustRulesTitle"),
      body: t("landingTrustRulesBody"),
    },
  ];

  return (
    <div className="flex flex-col">
      <section className="hero-wash text-hero-foreground">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 md:grid-cols-[1.15fr_0.85fr] md:items-center md:py-20">
          <div className="flex flex-col gap-5">
            <p className="w-fit rounded-full bg-white/10 px-3 py-1 text-sm font-medium text-white/90">
              {t("landingHeroEyebrow")}
            </p>
            <h1 className="text-4xl font-extrabold tracking-tight text-white md:text-5xl">
              {t("landingHeroTitle")}
            </h1>
            <p className="max-w-xl text-base text-white/80 md:text-lg">
              {t("tagline")}
            </p>
            <p className="max-w-xl text-sm text-white/70">{t("landingHeroBody")}</p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link to={user ? "/requests/new" : "/register"}>
                <Button
                  type="button"
                  className="h-11 w-full bg-warm px-5 text-base text-warm-foreground hover:bg-warm/90 sm:w-auto"
                >
                  {t("landingCtaRequest")}
                </Button>
              </Link>
              <Link to="/requests">
                <Button
                  type="button"
                  variant="secondary"
                  className="h-11 w-full bg-white px-5 text-base text-hero hover:bg-white/90 sm:w-auto"
                >
                  {t("landingCtaBrowse")}
                </Button>
              </Link>
            </div>
            {loading ? (
              <p className="text-sm text-white/70">{t("authLoading")}</p>
            ) : user ? (
              <p className="text-sm text-white/80">
                {t("signedInAs", { name: user.name })}
              </p>
            ) : null}
          </div>

          <div
            className="relative overflow-hidden rounded-3xl border border-white/15 bg-white/8 p-6 shadow-lg backdrop-blur-sm"
            aria-hidden="true"
          >
            <p className="text-sm font-semibold text-white/80">
              {t("landingRouteMotifTitle")}
            </p>
            <svg viewBox="0 0 320 180" className="mt-4 h-40 w-full rtl:-scale-x-100">
              <path
                d="M28 132 C 90 132, 110 48, 168 58 S 250 128, 292 46"
                fill="none"
                stroke="rgb(201 132 42)"
                strokeWidth="3"
                strokeDasharray="7 8"
                strokeLinecap="round"
              />
              <circle cx="28" cy="132" r="8" fill="white" />
              <circle cx="292" cy="46" r="8" fill="#c9842a" />
            </svg>
            <div className="flex items-center justify-between text-sm font-semibold">
              <span>{t("landingRouteOrigin")}</span>
              <span>{t("countryEgypt")}</span>
            </div>
          </div>
        </div>
      </section>

      <section
        id="how-it-works"
        className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-14"
      >
        <div className="max-w-2xl">
          <h2 className="text-3xl font-extrabold">{t("landingHowTitle")}</h2>
          <p className="mt-2 text-muted-foreground">{t("landingHowIntro")}</p>
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <article className="rounded-3xl border border-border bg-card p-6 shadow-sm">
            <h3 className="text-xl font-bold">{t("landingNeedTitle")}</h3>
            <ol className="mt-5 flex flex-col gap-4">
              {needSteps.map((step, index) => (
                <li key={step.title} className="flex gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-bold text-primary">
                    {index + 1}
                  </span>
                  <div>
                    <p className="font-semibold">{step.title}</p>
                    <p className="text-sm text-muted-foreground">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </article>
          <article className="rounded-3xl border border-border bg-card p-6 shadow-sm">
            <h3 className="text-xl font-bold">{t("landingTravelTitle")}</h3>
            <ol className="mt-5 flex flex-col gap-4">
              {travelSteps.map((step, index) => (
                <li key={step.title} className="flex gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-foreground">
                    {index + 1}
                  </span>
                  <div>
                    <p className="font-semibold">{step.title}</p>
                    <p className="text-sm text-muted-foreground">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </article>
        </div>
      </section>

      <section className="bg-card/70">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-14">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-extrabold">{t("landingTrustTitle")}</h2>
            <p className="mt-2 text-muted-foreground">{t("landingTrustIntro")}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {trustItems.map((item) => (
              <article
                key={item.title}
                className="rounded-2xl border border-border bg-card p-5 shadow-sm"
              >
                <span className="mb-4 flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">
                  <item.icon className="size-5" aria-hidden="true" />
                </span>
                <h3 className="font-bold">{item.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{item.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-14">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-3xl font-extrabold">{t("landingRecentTitle")}</h2>
          <Link className="text-sm font-semibold text-primary" to="/requests">
            {t("landingSeeAll")}
          </Link>
        </div>

        {requestsQuery.isPending || countriesQuery.isPending ? (
          <p>{t("requestsLoading")}</p>
        ) : null}
        {requestsQuery.isError || countriesQuery.isError ? (
          <p>
            {t("requestsLoadError")}
            {requestsQuery.error instanceof ApiError
              ? ` ${t(`errors.${requestsQuery.error.code}`)}`
              : ""}
          </p>
        ) : null}
        {requestsQuery.data?.requests.length === 0 ? (
          <p>{t("requestsEmpty")}</p>
        ) : null}

        <div className="grid gap-4 md:grid-cols-3">
          {recent.map((item) => {
            const country = countriesByCode.get(item.countryCode);
            return (
              <RequestCard
                key={item.id}
                request={item}
                originName={
                  country
                    ? countryName(country, i18n.language)
                    : item.countryCode
                }
              />
            );
          })}
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 pb-14">
        <div className="rounded-3xl bg-primary px-6 py-10 text-center text-primary-foreground md:px-12">
          <h2 className="text-3xl font-extrabold text-white">
            {t("landingCtaTitle")}
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-white/80">
            {t("landingCtaBody")}
          </p>
          <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
            {user ? (
              <Link to="/requests/new">
                <Button
                  type="button"
                  className="h-11 bg-warm px-5 text-warm-foreground hover:bg-warm/90"
                >
                  {t("landingCtaRequest")}
                </Button>
              </Link>
            ) : (
              <Link to="/register">
                <Button
                  type="button"
                  className="h-11 bg-warm px-5 text-warm-foreground hover:bg-warm/90"
                >
                  {t("landingCtaAction")}
                </Button>
              </Link>
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 pb-16">
        <div className="rounded-3xl border border-border bg-card p-6 shadow-sm">
          <h2 className="text-xl font-bold">{t("landingDemoTitle")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("landingDemoIntro")}
          </p>
          <p className="mt-2 text-sm font-medium text-warm">{t("demoDisclaimer")}</p>
          {user ? (
            <p className="mt-4 text-sm">{t("signedInAs", { name: user.name })}</p>
          ) : (
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                disabled={demoBusy !== null}
                onClick={() => void loginDemo("customer@bringit.local")}
              >
                {t("landingDemoCustomer")}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={demoBusy !== null}
                onClick={() => void loginDemo("traveller@bringit.local")}
              >
                {t("landingDemoTraveller")}
              </Button>
            </div>
          )}
          {demoError ? (
            <p className="mt-3 text-sm text-destructive">
              {t(`errors.${demoError}`)}
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
