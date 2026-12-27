import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import {
  DISPUTE_REASONS,
  disputeReasonSchema,
  type DisputeReason,
} from "@bringit/shared";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";
import {
  ApiError,
  cancelOrder,
  disputeOrder,
  fetchOrderReceipt,
  getOrder,
  purchaseOrder,
  releaseOrder,
  shipOrder,
} from "@/lib/api";
import { formatDateOnly } from "@/features/requests/country-name";

function formatMinor(amountMinor: number, language: string): string {
  return new Intl.NumberFormat(language, {
    style: "currency",
    currency: "EGP",
  }).format(amountMinor / 100);
}

export function OrderPage() {
  const { t, i18n } = useTranslation();
  const { id } = useParams();
  const { user, loading } = useAuth();
  const queryClient = useQueryClient();
  const [receipt, setReceipt] = useState<File | null>(null);
  const [code, setCode] = useState("");
  const [reason, setReason] = useState<DisputeReason | "">("");
  const orderQuery = useQuery({
    queryKey: ["orders", id],
    enabled: Boolean(user && id),
    queryFn: () => getOrder(id!),
  });
  const receiptQuery = useQuery({
    queryKey: ["orders", id, "receipt"],
    enabled: Boolean(user && id && orderQuery.data?.receiptAvailable),
    queryFn: () => fetchOrderReceipt(id!),
  });
  const receiptUrl = useMemo(
    () => (receiptQuery.data ? URL.createObjectURL(receiptQuery.data) : null),
    [receiptQuery.data],
  );

  useEffect(() => {
    return () => {
      if (receiptUrl) {
        URL.revokeObjectURL(receiptUrl);
      }
    };
  }, [receiptUrl]);

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["orders"] });
    await queryClient.invalidateQueries({ queryKey: ["wallet"] });
  };

  const purchaseMutation = useMutation({
    mutationFn: () => purchaseOrder(id!, receipt!),
    onSuccess: invalidate,
  });
  const shipMutation = useMutation({
    mutationFn: () => shipOrder(id!),
    onSuccess: invalidate,
  });
  const releaseMutation = useMutation({
    mutationFn: () => releaseOrder(id!, code),
    onSuccess: invalidate,
  });
  const cancelMutation = useMutation({
    mutationFn: () => cancelOrder(id!),
    onSuccess: invalidate,
  });
  const disputeMutation = useMutation({
    mutationFn: () => disputeOrder(id!, reason as DisputeReason),
    onSuccess: invalidate,
  });

  function onPurchase(event: FormEvent) {
    event.preventDefault();
    if (!receipt) {
      return;
    }
    purchaseMutation.mutate();
  }

  function onRelease(event: FormEvent) {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      return;
    }
    releaseMutation.mutate();
  }

  function onDispute(event: FormEvent) {
    event.preventDefault();
    if (!disputeReasonSchema.safeParse(reason).success) {
      return;
    }
    disputeMutation.mutate();
  }

  if (loading) {
    return <p>{t("authLoading")}</p>;
  }
  if (!user) {
    return <p>{t("ordersLoginRequired")}</p>;
  }
  if (orderQuery.isPending) {
    return <p>{t("orderLoading")}</p>;
  }
  if (orderQuery.isError || !orderQuery.data) {
    const codeName =
      orderQuery.error instanceof ApiError ? orderQuery.error.code : "NOT_FOUND";
    return (
      <p>
        {t(`errors.${codeName}`)}{" "}
        <Link className="underline" to="/orders">
          {t("ordersBack")}
        </Link>
      </p>
    );
  }

  const order = orderQuery.data;
  const isCustomer = user.id === order.customerId;
  const isTraveller = user.id === order.travellerId;
  const mutationError =
    purchaseMutation.error ??
    shipMutation.error ??
    releaseMutation.error ??
    cancelMutation.error ??
    disputeMutation.error;

  return (
    <section className="flex flex-col gap-4">
      <Link className="underline" to="/orders">
        {t("ordersBack")}
      </Link>
      <h1 className="text-3xl font-bold" dir="auto">
        {order.requestTitle}
      </h1>
      <p>{t(`orderStatus.${order.status}`)}</p>
      <p>
        {t("orderItemPrice")}: {formatMinor(order.itemPriceMinor, i18n.language)}
      </p>
      <p>
        {t("orderFee")}: {formatMinor(order.feeMinor, i18n.language)}
      </p>
      <p>
        {t("orderTotal")}: {formatMinor(order.totalMinor, i18n.language)}
      </p>
      <p>
        {t("orderDeliveryDate", {
          date: formatDateOnly(order.deliveryDate, i18n.language),
        })}
      </p>
      <p>
        <Link className="underline" to={`/chat/${order.conversationId}`}>
          {t("orderOpenChat")}
        </Link>
      </p>

      <h2 className="text-xl font-semibold">{t("orderTimeline")}</h2>
      <ol className="flex flex-col gap-2">
        {order.events.map((event) => (
          <li key={event.id}>
            {t(`orderStatus.${event.toStatus}`)} ·{" "}
            {new Intl.DateTimeFormat(i18n.language, {
              dateStyle: "medium",
              timeStyle: "short",
            }).format(new Date(event.createdAt))}
          </li>
        ))}
      </ol>

      {receiptUrl ? (
        <img
          className="max-h-80 rounded-lg border"
          src={receiptUrl}
          alt={t("orderReceiptAlt")}
        />
      ) : null}

      {isTraveller && order.status === "FUNDED" ? (
        <form className="flex flex-col gap-2" onSubmit={onPurchase}>
          <label className="flex flex-col gap-1">
            {t("orderReceiptLabel")}
            <input
              type="file"
              accept="image/jpeg,image/png"
              onChange={(event) => setReceipt(event.target.files?.[0] ?? null)}
            />
          </label>
          <Button type="submit" disabled={!receipt || purchaseMutation.isPending}>
            {t("orderPurchase")}
          </Button>
        </form>
      ) : null}

      {isTraveller && order.status === "PURCHASED" ? (
        <Button
          type="button"
          disabled={shipMutation.isPending}
          onClick={() => shipMutation.mutate()}
        >
          {t("orderShip")}
        </Button>
      ) : null}

      {isCustomer && order.status === "IN_TRANSIT" && order.deliveryCode ? (
        <div className="rounded-lg border p-3">
          <p>{t("orderCodeWarning")}</p>
          <p className="text-2xl font-semibold tracking-widest">
            {order.deliveryCode}
          </p>
        </div>
      ) : null}

      {isTraveller && order.status === "IN_TRANSIT" ? (
        <form className="flex flex-col gap-2" onSubmit={onRelease}>
          {order.codeLocked ? <p>{t("orderCodeLocked")}</p> : null}
          <label className="flex flex-col gap-1">
            {t("orderCodeLabel")}
            <input
              className="rounded-md border px-3 py-2"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          </label>
          <Button
            type="submit"
            disabled={order.codeLocked || releaseMutation.isPending}
          >
            {t("orderRelease")}
          </Button>
        </form>
      ) : null}

      {(isCustomer || isTraveller) && order.status === "FUNDED" ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm">{t("orderCancelHint")}</p>
          <Button
            type="button"
            variant="outline"
            disabled={cancelMutation.isPending}
            onClick={() => cancelMutation.mutate()}
          >
            {t("orderCancel")}
          </Button>
        </div>
      ) : null}

      {(isCustomer || isTraveller) &&
      (order.status === "FUNDED" ||
        order.status === "PURCHASED" ||
        order.status === "IN_TRANSIT") ? (
        <form className="flex flex-col gap-2" onSubmit={onDispute}>
          <p className="text-sm">{t("orderDisputeHint")}</p>
          <label className="flex flex-col gap-1">
            {t("orderDisputeReason")}
            <select
              className="rounded-md border px-3 py-2"
              value={reason}
              onChange={(event) =>
                setReason(event.target.value as DisputeReason | "")
              }
            >
              <option value="">{t("orderDisputeReasonPlaceholder")}</option>
              {DISPUTE_REASONS.map((value) => (
                <option key={value} value={value}>
                  {t(`disputeReason.${value}`)}
                </option>
              ))}
            </select>
          </label>
          <Button
            type="submit"
            variant="outline"
            disabled={!reason || disputeMutation.isPending}
          >
            {t("orderDispute")}
          </Button>
        </form>
      ) : null}

      {order.status === "DISPUTED" ? <p>{t("orderDisputeWaiting")}</p> : null}

      {mutationError ? (
        <p className="text-sm text-destructive">
          {t(
            `errors.${
              mutationError instanceof ApiError ? mutationError.code : "UNKNOWN"
            }`,
          )}
        </p>
      ) : null}
    </section>
  );
}
