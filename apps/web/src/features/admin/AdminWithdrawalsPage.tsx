import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";
import {
  ApiError,
  listAdminWithdrawals,
  markAdminWithdrawalPaid,
  rejectAdminWithdrawal,
} from "@/lib/api";

function formatMinor(amountMinor: number, language: string): string {
  return new Intl.NumberFormat(language, {
    style: "currency",
    currency: "EGP",
  }).format(amountMinor / 100);
}

export function AdminWithdrawalsPage() {
  const { t, i18n } = useTranslation();
  const { user, loading } = useAuth();
  const queryClient = useQueryClient();
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const listQuery = useQuery({
    queryKey: ["admin", "withdrawals"],
    enabled: Boolean(user?.isAdmin),
    queryFn: listAdminWithdrawals,
  });
  const decision = useMutation({
    mutationFn: (input: { id: string; action: "paid" | "reject" }) =>
      input.action === "paid"
        ? markAdminWithdrawalPaid(input.id)
        : rejectAdminWithdrawal(input.id),
    onSuccess: async () => {
      setErrorCode(null);
      await queryClient.invalidateQueries({ queryKey: ["admin", "withdrawals"] });
      await queryClient.invalidateQueries({ queryKey: ["wallet"] });
      await queryClient.invalidateQueries({ queryKey: ["withdrawals"] });
    },
    onError: (error: unknown) => {
      setErrorCode(error instanceof ApiError ? error.code : "UNKNOWN");
    },
  });

  if (loading) {
    return <p>{t("authLoading")}</p>;
  }
  if (!user) {
    return <p>{t("walletLoginRequired")}</p>;
  }
  if (!user.isAdmin) {
    return <p>{t("errors.FORBIDDEN")}</p>;
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">{t("adminWithdrawalsTitle")}</h1>
      {listQuery.isPending ? <p>{t("adminWithdrawalsLoading")}</p> : null}
      {listQuery.isError ? <p>{t("adminWithdrawalsLoadError")}</p> : null}
      {listQuery.data?.length === 0 ? <p>{t("adminWithdrawalsEmpty")}</p> : null}
      {errorCode ? (
        <p className="text-sm text-destructive">{t(`errors.${errorCode}`)}</p>
      ) : null}
      <ul className="flex flex-col gap-3">
        {listQuery.data?.map((item) => (
          <li key={item.id} className="flex flex-col gap-2 rounded-lg border p-3">
            <p dir="auto">
              {item.userName} · {item.userEmail}
            </p>
            <p>
              {t(`withdrawalMethod.${item.method}`)} ·{" "}
              <span dir="auto">{item.destination}</span> ·{" "}
              {formatMinor(item.amountMinor, i18n.language)} ·{" "}
              {t(`withdrawalStatus.${item.status}`)}
            </p>
            {item.status === "PENDING" ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={decision.isPending}
                  onClick={() => decision.mutate({ id: item.id, action: "paid" })}
                >
                  {t("adminWithdrawalPaid")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={decision.isPending}
                  onClick={() =>
                    decision.mutate({ id: item.id, action: "reject" })
                  }
                >
                  {t("adminWithdrawalReject")}
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
