import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";
import {
  ApiError,
  closeRequest,
  getMyVerification,
  getRequest,
  listCountries,
  startConversation,
} from "@/lib/api";
import { countryName, formatDateOnly } from "./country-name";

export function RequestDetailPage() {
  const { t, i18n } = useTranslation();
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const requestQuery = useQuery({
    queryKey: ["requests", "detail", id],
    enabled: Boolean(id),
    queryFn: () => getRequest(id!),
  });
  const countriesQuery = useQuery({
    queryKey: ["countries"],
    queryFn: listCountries,
  });
  const verificationQuery = useQuery({
    queryKey: ["verification", "me"],
    enabled: Boolean(user),
    queryFn: getMyVerification,
  });

  const closeMutation = useMutation({
    mutationFn: () => closeRequest(id!),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["requests"] });
    },
  });
  const chatMutation = useMutation({
    mutationFn: () => startConversation(id!),
    onSuccess: (conversation) => {
      navigate(`/chat/${conversation.id}`);
    },
  });

  if (requestQuery.isPending) {
    return <p>{t("requestsDetailLoading")}</p>;
  }
  if (requestQuery.isError || !requestQuery.data) {
    const code =
      requestQuery.error instanceof ApiError
        ? requestQuery.error.code
        : "NOT_FOUND";
    return (
      <p>
        {t(`errors.${code}`)}{" "}
        <Link className="underline" to="/requests">
          {t("requestsBack")}
        </Link>
      </p>
    );
  }

  const request = requestQuery.data;
  const country = countriesQuery.data?.find(
    (item) => item.code === request.countryCode,
  );
  const isOwner = user?.id === request.customerId;
  const canClose = Boolean(user && !request.closedAt && (isOwner || user.isAdmin));
  const canMessage = Boolean(
    user &&
      !isOwner &&
      !request.closedAt &&
      verificationQuery.data?.verified,
  );

  return (
    <section className="flex flex-col gap-4">
      <Link className="underline" to="/requests">
        {t("requestsBack")}
      </Link>
      <h1 className="text-3xl font-bold" dir="auto">
        {request.title}
      </h1>
      {request.closedAt ? <p>{t("requestsClosed")}</p> : null}
      <p>
        {t("requestsCountry")}:{" "}
        {country ? countryName(country, i18n.language) : request.countryCode}
      </p>
      <p>
        {t("requestsDeadline", {
          date: formatDateOnly(request.deadline, i18n.language),
        })}
      </p>
      <p>
        {t("requestsProductUrl")}:{" "}
        <a
          className="break-all underline"
          href={request.productUrl}
          target="_blank"
          rel="noreferrer"
          dir="auto"
        >
          {request.productUrl}
        </a>
      </p>
      <p className="rounded-lg border p-3 text-sm">{t("customsDisclaimer")}</p>
      {canMessage ? (
        <Button
          type="button"
          disabled={chatMutation.isPending}
          onClick={() => chatMutation.mutate()}
        >
          {t("requestsMessage")}
        </Button>
      ) : null}
      {chatMutation.isError ? (
        <p className="text-sm text-destructive">
          {t(
            `errors.${
              chatMutation.error instanceof ApiError
                ? chatMutation.error.code
                : "UNKNOWN"
            }`,
          )}
        </p>
      ) : null}
      {canClose ? (
        <Button
          type="button"
          variant={user?.isAdmin && !isOwner ? "destructive" : "outline"}
          disabled={closeMutation.isPending}
          onClick={() => closeMutation.mutate()}
        >
          {user?.isAdmin && !isOwner
            ? t("requestsAdminRemove")
            : t("requestsClose")}
        </Button>
      ) : null}
      {closeMutation.isError ? (
        <p className="text-sm text-destructive">
          {t(
            `errors.${
              closeMutation.error instanceof ApiError
                ? closeMutation.error.code
                : "UNKNOWN"
            }`,
          )}
        </p>
      ) : null}
    </section>
  );
}
