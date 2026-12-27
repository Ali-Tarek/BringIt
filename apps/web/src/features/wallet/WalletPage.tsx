import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import {
  FAKE_WITHDRAWAL_DESTINATIONS,
  MAX_TOPUP_MINOR,
  MIN_TOPUP_MINOR,
  type WithdrawalMethod,
} from "@bringit/shared";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";
import {
  ApiError,
  createTopup,
  createWithdrawal,
  getTopup,
  getWallet,
  listWithdrawals,
} from "@/lib/api";

function formatMinor(amountMinor: number, language: string): string {
  return new Intl.NumberFormat(language, {
    style: "currency",
    currency: "EGP",
  }).format(amountMinor / 100);
}

export function WalletPage() {
  const { t, i18n } = useTranslation();
  const { user, loading } = useAuth();
  const queryClient = useQueryClient();
  const [amountEgp, setAmountEgp] = useState("50");
  const [withdrawEgp, setWithdrawEgp] = useState("50");
  const [method, setMethod] = useState<WithdrawalMethod>("INSTAPAY");
  const walletQuery = useQuery({
    queryKey: ["wallet"],
    enabled: Boolean(user),
    queryFn: getWallet,
  });
  const withdrawalsQuery = useQuery({
    queryKey: ["withdrawals"],
    enabled: Boolean(user),
    queryFn: listWithdrawals,
  });
  const topupMutation = useMutation({
    mutationFn: (amountMinor: number) => createTopup(amountMinor),
    onSuccess: (created) => {
      window.location.assign(created.checkoutUrl);
    },
  });
  const withdrawMutation = useMutation({
    mutationFn: (amountMinor: number) =>
      createWithdrawal({
        method,
        destination: FAKE_WITHDRAWAL_DESTINATIONS[method],
        amountMinor,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["wallet"] });
      await queryClient.invalidateQueries({ queryKey: ["withdrawals"] });
    },
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const egp = Number(amountEgp);
    if (!Number.isFinite(egp)) {
      return;
    }
    topupMutation.mutate(Math.round(egp * 100));
  }

  function onWithdraw(event: FormEvent) {
    event.preventDefault();
    const egp = Number(withdrawEgp);
    if (!Number.isFinite(egp) || egp <= 0) {
      return;
    }
    withdrawMutation.mutate(Math.round(egp * 100));
  }

  if (loading) {
    return <p>{t("authLoading")}</p>;
  }
  if (!user) {
    return <p>{t("walletLoginRequired")}</p>;
  }
  if (walletQuery.isPending) {
    return <p>{t("walletLoading")}</p>;
  }
  if (walletQuery.isError || !walletQuery.data) {
    return <p>{t("walletLoadError")}</p>;
  }

  const wallet = walletQuery.data;

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">{t("walletTitle")}</h1>
      <p className="text-muted-foreground">{t("demoDisclaimer")}</p>
      <p>
        {t("walletAvailable")}: {formatMinor(wallet.availableMinor, i18n.language)}
      </p>
      <p>
        {t("walletHeld")}: {formatMinor(wallet.heldMinor, i18n.language)}
      </p>
      <form className="flex flex-col gap-2" onSubmit={onSubmit}>
        <label className="flex flex-col gap-1">
          {t("walletTopupAmount")}
          <input
            className="rounded-md border px-3 py-2"
            type="number"
            min={MIN_TOPUP_MINOR / 100}
            max={MAX_TOPUP_MINOR / 100}
            step="0.01"
            value={amountEgp}
            onChange={(event) => setAmountEgp(event.target.value)}
          />
        </label>
        <p className="text-sm text-muted-foreground">
          {t("walletTopupLimits", {
            min: formatMinor(MIN_TOPUP_MINOR, i18n.language),
            max: formatMinor(MAX_TOPUP_MINOR, i18n.language),
          })}
        </p>
        <Button type="submit" disabled={topupMutation.isPending}>
          {t("walletTopup")}
        </Button>
      </form>
      {topupMutation.isError ? (
        <p className="text-sm text-destructive">
          {t(
            `errors.${
              topupMutation.error instanceof ApiError
                ? topupMutation.error.code
                : "UNKNOWN"
            }`,
          )}
        </p>
      ) : null}
      <form className="flex flex-col gap-2" onSubmit={onWithdraw}>
        <h2 className="text-xl font-semibold">{t("walletWithdraw")}</h2>
        <p className="text-sm text-muted-foreground">{t("walletWithdrawFake")}</p>
        <label className="flex flex-col gap-1">
          {t("walletWithdrawMethod")}
          <select
            className="rounded-md border px-3 py-2"
            value={method}
            onChange={(event) =>
              setMethod(event.target.value as WithdrawalMethod)
            }
          >
            <option value="INSTAPAY">{t("withdrawalMethod.INSTAPAY")}</option>
            <option value="MOBILE_WALLET">
              {t("withdrawalMethod.MOBILE_WALLET")}
            </option>
            <option value="BANK">{t("withdrawalMethod.BANK")}</option>
          </select>
        </label>
        <p>
          {t("walletWithdrawDestination")}:{" "}
          <span dir="auto">{FAKE_WITHDRAWAL_DESTINATIONS[method]}</span>
        </p>
        <label className="flex flex-col gap-1">
          {t("walletWithdrawAmount")}
          <input
            className="rounded-md border px-3 py-2"
            type="number"
            min="0.01"
            step="0.01"
            value={withdrawEgp}
            onChange={(event) => setWithdrawEgp(event.target.value)}
          />
        </label>
        <Button type="submit" disabled={withdrawMutation.isPending}>
          {t("walletWithdraw")}
        </Button>
      </form>
      {withdrawMutation.isError ? (
        <p className="text-sm text-destructive">
          {t(
            `errors.${
              withdrawMutation.error instanceof ApiError
                ? withdrawMutation.error.code
                : "UNKNOWN"
            }`,
          )}
        </p>
      ) : null}
      <h2 className="text-xl font-semibold">{t("walletWithdrawals")}</h2>
      {withdrawalsQuery.data?.length === 0 ? (
        <p>{t("walletWithdrawalsEmpty")}</p>
      ) : null}
      <ul className="flex flex-col gap-2">
        {withdrawalsQuery.data?.map((item) => (
          <li key={item.id}>
            {t(`withdrawalMethod.${item.method}`)} ·{" "}
            {formatMinor(item.amountMinor, i18n.language)} ·{" "}
            {t(`withdrawalStatus.${item.status}`)}
          </li>
        ))}
      </ul>
      <h2 className="text-xl font-semibold">{t("walletHistory")}</h2>
      {wallet.history.length === 0 ? <p>{t("walletHistoryEmpty")}</p> : null}
      <ul className="flex flex-col gap-2">
        {wallet.history.map((item) => (
          <li key={item.id}>
            {t(`walletHistoryType.${item.type}`)}{" "}
            {item.direction === "CREDIT" ? "+" : "−"}
            {formatMinor(item.amountMinor, i18n.language)}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function WalletReturnPage() {
  const { t } = useTranslation();
  const { user, loading } = useAuth();
  const [params] = useSearchParams();
  const topupId = params.get("topupId");
  const topupQuery = useQuery({
    queryKey: ["topup", topupId],
    enabled: Boolean(user && topupId),
    queryFn: () => getTopup(topupId!),
    refetchInterval: (query) =>
      query.state.data?.status === "PENDING" ? 2000 : false,
  });

  if (loading) {
    return <p>{t("authLoading")}</p>;
  }
  if (!user) {
    return <p>{t("walletLoginRequired")}</p>;
  }
  if (!topupId) {
    return <p>{t("errors.NOT_FOUND")}</p>;
  }
  if (topupQuery.isPending) {
    return <p>{t("walletCheckingPayment")}</p>;
  }
  if (topupQuery.isError || !topupQuery.data) {
    return <p>{t("walletLoadError")}</p>;
  }

  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-3xl font-bold">{t("walletCheckingPayment")}</h1>
      <p>{t(`walletTopupStatus.${topupQuery.data.status}`)}</p>
      <Link className="underline" to="/wallet">
        {t("walletBack")}
      </Link>
    </section>
  );
}
