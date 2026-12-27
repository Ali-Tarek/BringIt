import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { ArrowRight, BadgeCheck, CalendarDays, UserRound } from "lucide-react";
import type { RequestSummary } from "@bringit/shared";
import { formatDateOnly } from "@/features/requests/country-name";

type RequestCardProps = {
  request: RequestSummary;
  originName: string;
};

export function RequestCard({ request, originName }: RequestCardProps) {
  const { t, i18n } = useTranslation();

  return (
    <Link
      to={`/requests/${request.id}`}
      className="group flex h-full flex-col rounded-2xl border border-border/80 bg-card p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md"
    >
      <h3 className="line-clamp-2 text-lg font-bold" dir="auto">
        {request.title}
      </h3>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm font-semibold">
        <span>{originName}</span>
        <ArrowRight
          className="size-4 text-warm rtl:rotate-180"
          aria-hidden="true"
        />
        <span>{t("countryEgypt")}</span>
      </div>
      <p className="sr-only">{t("routeToEgypt", { country: originName })}</p>

      <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
        <CalendarDays className="size-4 text-primary" aria-hidden="true" />
        {t("requestsDeadline", {
          date: formatDateOnly(request.deadline, i18n.language),
        })}
      </p>

      <div className="mt-auto flex items-center gap-2 border-t border-border/70 pt-4 text-sm">
        <span className="flex size-8 items-center justify-center rounded-full bg-secondary text-primary">
          <UserRound className="size-4" aria-hidden="true" />
        </span>
        <span className="font-medium">{t("requestCustomerLabel")}</span>
        <span className="ms-auto inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">
          <BadgeCheck className="size-3.5" aria-hidden="true" />
          {t("requestVerifiedBadge")}
        </span>
      </div>
    </Link>
  );
}
