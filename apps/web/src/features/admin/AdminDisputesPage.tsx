import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";
import { ApiError, listAdminDisputes, resolveAdminDispute } from "@/lib/api";

function formatMinor(amountMinor: number, language: string): string {
  return new Intl.NumberFormat(language, {
    style: "currency",
    currency: "EGP",
  }).format(amountMinor / 100);
}

export function AdminDisputesPage() {
  const { t, i18n } = useTranslation();
  const { user, loading } = useAuth();
  const queryClient = useQueryClient();
  const [resolution, setResolution] = useState<Record<string, string>>({});
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const listQuery = useQuery({
    queryKey: ["admin", "disputes"],
    enabled: Boolean(user?.isAdmin),
    queryFn: listAdminDisputes,
  });
  const resolveMutation = useMutation({
    mutationFn: (input: {
      id: string;
      outcome: "COMPLETED" | "REFUNDED";
    }) => {
      const text = resolution[input.id]?.trim() ?? "";
      if (!text) {
        throw new ApiError(400, "VALIDATION_ERROR");
      }
      return resolveAdminDispute(input.id, {
        outcome: input.outcome,
        resolution: text,
      });
    },
    onSuccess: async () => {
      setErrorCode(null);
      await queryClient.invalidateQueries({ queryKey: ["admin", "disputes"] });
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
      await queryClient.invalidateQueries({ queryKey: ["wallet"] });
    },
    onError: (error: unknown) => {
      setErrorCode(error instanceof ApiError ? error.code : "UNKNOWN");
    },
  });

  if (loading) {
    return <p>{t("authLoading")}</p>;
  }
  if (!user) {
    return <p>{t("ordersLoginRequired")}</p>;
  }
  if (!user.isAdmin) {
    return <p>{t("errors.FORBIDDEN")}</p>;
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">{t("adminDisputesTitle")}</h1>
      {listQuery.isPending ? <p>{t("adminDisputesLoading")}</p> : null}
      {listQuery.isError ? <p>{t("adminDisputesLoadError")}</p> : null}
      {listQuery.data?.length === 0 ? <p>{t("adminDisputesEmpty")}</p> : null}
      {errorCode ? (
        <p className="text-sm text-destructive">{t(`errors.${errorCode}`)}</p>
      ) : null}
      <ul className="flex flex-col gap-3">
        {listQuery.data?.map((dispute) => (
          <li key={dispute.id} className="flex flex-col gap-2 rounded-lg border p-3">
            <p dir="auto">{dispute.requestTitle}</p>
            <p>
              {t(`disputeReason.${dispute.reason}`)} ·{" "}
              {t(`orderStatus.${dispute.orderStatus}`)} ·{" "}
              {formatMinor(dispute.totalMinor, i18n.language)}
            </p>
            <p>
              <Link className="underline" to={`/orders/${dispute.orderId}`}>
                {t("adminDisputeOpenOrder")}
              </Link>
              {" · "}
              <Link className="underline" to={`/chat/${dispute.conversationId}`}>
                {t("adminDisputeOpenChat")}
              </Link>
            </p>
            {dispute.resolvedAt ? (
              <p dir="auto">{dispute.resolution}</p>
            ) : (
              <>
                <label className="flex flex-col gap-1 text-sm">
                  {t("adminDisputeResolution")}
                  <textarea
                    className="min-h-16 rounded-md border px-3 py-2"
                    dir="auto"
                    value={resolution[dispute.id] ?? ""}
                    onChange={(event) =>
                      setResolution((current) => ({
                        ...current,
                        [dispute.id]: event.target.value,
                      }))
                    }
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    disabled={resolveMutation.isPending}
                    onClick={() =>
                      resolveMutation.mutate({
                        id: dispute.id,
                        outcome: "COMPLETED",
                      })
                    }
                  >
                    {t("adminDisputeRelease")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={resolveMutation.isPending}
                    onClick={() =>
                      resolveMutation.mutate({
                        id: dispute.id,
                        outcome: "REFUNDED",
                      })
                    }
                  >
                    {t("adminDisputeRefund")}
                  </Button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
