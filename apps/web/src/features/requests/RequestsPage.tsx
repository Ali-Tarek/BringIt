import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { DEFAULT_REQUESTS_PAGE_SIZE } from "@bringit/shared";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";
import { ApiError, getMyVerification, listCountries, listRequests } from "@/lib/api";
import { countryName, formatDateOnly } from "./country-name";

export function RequestsPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [countryCode, setCountryCode] = useState("");
  const [page, setPage] = useState(1);

  const countriesQuery = useQuery({
    queryKey: ["countries"],
    queryFn: listCountries,
  });
  const requestsQuery = useQuery({
    queryKey: ["requests", countryCode, page, DEFAULT_REQUESTS_PAGE_SIZE],
    queryFn: () =>
      listRequests({
        countryCode: countryCode || undefined,
        page,
        pageSize: DEFAULT_REQUESTS_PAGE_SIZE,
      }),
  });
  const verificationQuery = useQuery({
    queryKey: ["verification", "me"],
    enabled: Boolean(user),
    queryFn: getMyVerification,
  });

  const countriesByCode = useMemo(() => {
    const map = new Map(
      (countriesQuery.data ?? []).map((country) => [country.code, country]),
    );
    return map;
  }, [countriesQuery.data]);

  const canPost = Boolean(user && verificationQuery.data?.verified);

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">{t("requestsTitle")}</h1>
        {canPost ? (
          <Link to="/requests/new">
            <Button type="button">{t("requestsNew")}</Button>
          </Link>
        ) : null}
      </div>

      <p className="rounded-lg border p-3 text-sm">{t("customsDisclaimer")}</p>

      {!user ? (
        <p>
          {t("requestsBrowseHint")}{" "}
          <Link className="underline" to="/login">
            {t("navLogin")}
          </Link>
        </p>
      ) : null}
      {user && verificationQuery.data && !verificationQuery.data.verified ? (
        <p>
          {t("requestsVerifyToPost")}{" "}
          <Link className="underline" to="/verification">
            {t("navVerification")}
          </Link>
        </p>
      ) : null}

      <label className="flex max-w-sm flex-col gap-1 text-sm">
        {t("requestsFilterCountry")}
        <select
          className="rounded-lg border bg-background px-3 py-2"
          value={countryCode}
          onChange={(event) => {
            setCountryCode(event.target.value);
            setPage(1);
          }}
        >
          <option value="">{t("requestsFilterAll")}</option>
          {countriesQuery.data?.map((country) => (
            <option key={country.code} value={country.code}>
              {countryName(country, i18n.language)}
            </option>
          ))}
        </select>
      </label>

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
      {requestsQuery.data?.requests.length === 0 ? <p>{t("requestsEmpty")}</p> : null}

      <ul className="flex flex-col gap-3">
        {requestsQuery.data?.requests.map((item) => {
          const country = countriesByCode.get(item.countryCode);
          return (
            <li key={item.id}>
              <Link
                className="block rounded-lg border p-4 hover:bg-muted/40"
                to={`/requests/${item.id}`}
              >
                <h2 className="font-semibold" dir="auto">
                  {item.title}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {country
                    ? countryName(country, i18n.language)
                    : item.countryCode}{" "}
                  · {t("requestsDeadline", {
                    date: formatDateOnly(item.deadline, i18n.language),
                  })}
                </p>
              </Link>
            </li>
          );
        })}
      </ul>

      {requestsQuery.data && requestsQuery.data.totalPages > 1 ? (
        <nav
          className="flex flex-wrap items-center justify-between gap-3"
          aria-label={t("requestsPagination")}
        >
          <Button
            type="button"
            variant="outline"
            disabled={page <= 1 || requestsQuery.isFetching}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            {t("requestsPrevPage")}
          </Button>
          <p className="text-sm text-muted-foreground">
            {t("requestsPageStatus", {
              page: requestsQuery.data.page,
              totalPages: requestsQuery.data.totalPages,
            })}
          </p>
          <Button
            type="button"
            variant="outline"
            disabled={
              page >= requestsQuery.data.totalPages || requestsQuery.isFetching
            }
            onClick={() => setPage((current) => current + 1)}
          >
            {t("requestsNextPage")}
          </Button>
        </nav>
      ) : null}
    </section>
  );
}
