import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { PROHIBITED_CATEGORIES, findProhibitedCategory } from "@bringit/shared";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";
import {
  ApiError,
  createRequest,
  getMyVerification,
  listCountries,
} from "@/lib/api";
import { cairoTomorrow, countryName } from "./country-name";

export function NewRequestPage() {
  const { t, i18n } = useTranslation();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [productUrl, setProductUrl] = useState("");
  const [title, setTitle] = useState("");
  const [countryCode, setCountryCode] = useState("");
  const [deadline, setDeadline] = useState("");
  const [confirmedRules, setConfirmedRules] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const countriesQuery = useQuery({
    queryKey: ["countries"],
    queryFn: listCountries,
  });
  const verificationQuery = useQuery({
    queryKey: ["verification", "me"],
    enabled: Boolean(user),
    queryFn: getMyVerification,
  });

  const createMutation = useMutation({
    mutationFn: createRequest,
    onSuccess: async (request) => {
      setErrorCode(null);
      await queryClient.invalidateQueries({ queryKey: ["requests"] });
      void navigate(`/requests/${request.id}`);
    },
    onError: (error: unknown) => {
      setErrorCode(error instanceof ApiError ? error.code : "UNKNOWN");
    },
  });

  if (loading) {
    return <p>{t("authLoading")}</p>;
  }
  if (!user) {
    return (
      <p>
        {t("requestsLoginToPost")}{" "}
        <Link className="underline" to="/login">
          {t("navLogin")}
        </Link>
      </p>
    );
  }
  if (verificationQuery.data && !verificationQuery.data.verified) {
    return (
      <p>
        {t("requestsVerifyToPost")}{" "}
        <Link className="underline" to="/verification">
          {t("navVerification")}
        </Link>
      </p>
    );
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!confirmedRules) {
      setErrorCode("RULES_CONFIRMATION_REQUIRED");
      return;
    }
    if (findProhibitedCategory(title, productUrl)) {
      setErrorCode("PROHIBITED_ITEM");
      return;
    }
    createMutation.mutate({
      productUrl,
      title,
      countryCode,
      deadline,
      confirmedRules,
    });
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">{t("requestsNewTitle")}</h1>
      <p className="rounded-lg border p-3 text-sm">{t("customsDisclaimer")}</p>

      <div className="rounded-lg border p-4">
        <h2 className="font-semibold">{t("prohibitedTitle")}</h2>
        <p className="mt-2 text-sm">{t("prohibitedIntro")}</p>
        <ul className="mt-2 list-disc ps-5 text-sm">
          {PROHIBITED_CATEGORIES.map((category) => (
            <li key={category}>{t(`prohibited.${category}`)}</li>
          ))}
        </ul>
      </div>

      <form className="flex flex-col gap-3" onSubmit={onSubmit}>
        <label className="flex flex-col gap-1 text-sm">
          {t("requestsProductUrl")}
          <input
            className="rounded-lg border bg-background px-3 py-2"
            type="url"
            required
            dir="auto"
            value={productUrl}
            onChange={(event) => setProductUrl(event.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t("requestsItemTitle")}
          <input
            className="rounded-lg border bg-background px-3 py-2"
            required
            maxLength={120}
            dir="auto"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t("requestsCountry")}
          <select
            className="rounded-lg border bg-background px-3 py-2"
            required
            value={countryCode}
            onChange={(event) => setCountryCode(event.target.value)}
          >
            <option value="">{t("requestsCountryPlaceholder")}</option>
            {countriesQuery.data?.map((country) => (
              <option key={country.code} value={country.code}>
                {countryName(country, i18n.language)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t("requestsDeadlineLabel")}
          <input
            className="rounded-lg border bg-background px-3 py-2"
            type="date"
            required
            min={cairoTomorrow()}
            value={deadline}
            onChange={(event) => setDeadline(event.target.value)}
          />
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input
            className="mt-1"
            type="checkbox"
            checked={confirmedRules}
            onChange={(event) => setConfirmedRules(event.target.checked)}
          />
          <span>{t("requestsConfirmRules")}</span>
        </label>
        {errorCode ? (
          <p className="text-sm text-destructive">{t(`errors.${errorCode}`)}</p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={createMutation.isPending}>
            {t("requestsSubmit")}
          </Button>
          <Link to="/requests">
            <Button type="button" variant="outline">
              {t("requestsBack")}
            </Button>
          </Link>
        </div>
      </form>
    </section>
  );
}
