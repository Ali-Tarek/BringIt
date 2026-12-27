import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { io } from "socket.io-client";
import {
  chatMessageSchema,
  dealSchema,
  type ChatMessage,
  type Deal,
} from "@bringit/shared";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";
import { formatDateOnly } from "@/features/requests/country-name";
import { webEnv } from "@/env";
import {
  acceptDeal,
  ApiError,
  declineDeal,
  getConversation,
  getAccessToken,
  listConversations,
  listDeals,
  listMessages,
  proposeDeal,
  sendMessage,
  withdrawDeal,
} from "@/lib/api";

function formatMinor(amountMinor: number, language: string): string {
  return new Intl.NumberFormat(language, {
    style: "currency",
    currency: "EGP",
  }).format(amountMinor / 100);
}

function socketUrl(): string {
  if (webEnv.VITE_SOCKET_URL) {
    return webEnv.VITE_SOCKET_URL;
  }
  if (import.meta.env.DEV) {
    return "http://localhost:4000";
  }
  return window.location.origin;
}

export function ChatListPage() {
  const { t } = useTranslation();
  const { user, loading } = useAuth();
  const conversationsQuery = useQuery({
    queryKey: ["conversations"],
    enabled: Boolean(user),
    queryFn: listConversations,
  });

  if (loading) {
    return <p>{t("authLoading")}</p>;
  }
  if (!user) {
    return <p>{t("chatLoginRequired")}</p>;
  }
  if (conversationsQuery.isPending) {
    return <p>{t("chatLoading")}</p>;
  }
  if (conversationsQuery.isError) {
    return <p>{t("chatLoadError")}</p>;
  }
  if (conversationsQuery.data.length === 0) {
    return <p>{t("chatEmpty")}</p>;
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">{t("chatTitle")}</h1>
      <ul className="flex flex-col gap-2">
        {conversationsQuery.data.map((conversation) => (
          <li key={conversation.id}>
            <Link className="underline" to={`/chat/${conversation.id}`} dir="auto">
              {conversation.requestTitle}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ChatThreadPage() {
  const { t, i18n } = useTranslation();
  const { id } = useParams();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");
  const [itemPrice, setItemPrice] = useState("");
  const [fee, setFee] = useState("0");
  const [deliveryDate, setDeliveryDate] = useState("");

  const conversationQuery = useQuery({
    queryKey: ["conversations", id],
    enabled: Boolean(user && id),
    queryFn: () => getConversation(id!),
  });
  const messagesQuery = useQuery({
    queryKey: ["messages", id],
    enabled: Boolean(user && id),
    queryFn: () => listMessages(id!),
  });
  const dealsQuery = useQuery({
    queryKey: ["deals", id],
    enabled: Boolean(user && id),
    queryFn: () => listDeals(id!),
  });

  const sendMutation = useMutation({
    mutationFn: (body: string) => sendMessage(id!, body),
    onSuccess: async () => {
      setDraft("");
      await queryClient.invalidateQueries({ queryKey: ["messages", id] });
    },
  });
  const proposeMutation = useMutation({
    mutationFn: () =>
      proposeDeal(id!, {
        itemPriceMinor: Math.round(Number(itemPrice) * 100),
        feeMinor: Math.round(Number(fee) * 100),
        deliveryDate,
      }),
    onSuccess: async () => {
      setItemPrice("");
      setFee("0");
      setDeliveryDate("");
      await queryClient.invalidateQueries({ queryKey: ["deals", id] });
    },
  });
  const acceptMutation = useMutation({
    mutationFn: (dealId: string) => acceptDeal(dealId),
    onSuccess: async (order) => {
      await queryClient.invalidateQueries({ queryKey: ["deals", id] });
      await queryClient.invalidateQueries({ queryKey: ["wallet"] });
      navigate(`/orders/${order.id}`);
    },
  });
  const declineMutation = useMutation({
    mutationFn: (dealId: string) => declineDeal(dealId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["deals", id] });
    },
  });
  const withdrawMutation = useMutation({
    mutationFn: (dealId: string) => withdrawDeal(dealId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["deals", id] });
    },
  });

  useEffect(() => {
    if (!id || !user) {
      return;
    }
    const token = getAccessToken();
    if (!token) {
      return;
    }
    const socket = io(socketUrl(), { auth: { token } });
    const refetch = () => {
      void queryClient.invalidateQueries({ queryKey: ["messages", id] });
    };
    socket.on("connect", () => {
      socket.emit("join", id);
      refetch();
    });
    socket.on("message", (payload: unknown) => {
      const parsed = chatMessageSchema.safeParse(payload);
      if (!parsed.success || parsed.data.conversationId !== id) {
        return;
      }
      queryClient.setQueryData<ChatMessage[]>(["messages", id], (current) => {
        const list = current ?? [];
        if (list.some((item) => item.id === parsed.data.id)) {
          return list;
        }
        return [...list, parsed.data];
      });
    });
    socket.on("deal", (payload: unknown) => {
      const parsed = dealSchema.safeParse(payload);
      if (!parsed.success || parsed.data.conversationId !== id) {
        return;
      }
      queryClient.setQueryData<Deal[]>(["deals", id], (current) => {
        const list = current ?? [];
        const index = list.findIndex((item) => item.id === parsed.data.id);
        if (index === -1) {
          return [...list, parsed.data];
        }
        const next = [...list];
        next[index] = parsed.data;
        return next;
      });
    });
    return () => {
      socket.disconnect();
    };
  }, [id, queryClient, user]);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body) {
      return;
    }
    sendMutation.mutate(body);
  }

  function onPropose(event: FormEvent) {
    event.preventDefault();
    if (!itemPrice || !deliveryDate) {
      return;
    }
    proposeMutation.mutate();
  }

  if (loading) {
    return <p>{t("authLoading")}</p>;
  }
  if (!user) {
    return <p>{t("chatLoginRequired")}</p>;
  }
  if (
    conversationQuery.isPending ||
    messagesQuery.isPending ||
    dealsQuery.isPending
  ) {
    return <p>{t("chatLoading")}</p>;
  }
  if (
    conversationQuery.isError ||
    messagesQuery.isError ||
    dealsQuery.isError ||
    !conversationQuery.data
  ) {
    const code =
      conversationQuery.error instanceof ApiError
        ? conversationQuery.error.code
        : messagesQuery.error instanceof ApiError
          ? messagesQuery.error.code
          : dealsQuery.error instanceof ApiError
            ? dealsQuery.error.code
            : "NOT_FOUND";
    return (
      <p>
        {t(`errors.${code}`)}{" "}
        <Link className="underline" to="/chat">
          {t("chatBack")}
        </Link>
      </p>
    );
  }

  const dealError =
    proposeMutation.error ??
    acceptMutation.error ??
    declineMutation.error ??
    withdrawMutation.error;
  const dealErrorCode =
    dealError instanceof ApiError ? dealError.code : dealError ? "UNKNOWN" : null;

  return (
    <section className="flex flex-col gap-4">
      <Link className="underline" to="/chat">
        {t("chatBack")}
      </Link>
      <h1 className="text-3xl font-bold" dir="auto">
        {conversationQuery.data.requestTitle}
      </h1>
      <p className="rounded-lg border p-3 text-sm">{t("chatPaymentWarning")}</p>
      <section className="flex flex-col gap-3 rounded-lg border p-3">
        <h2 className="text-xl font-semibold">{t("dealsTitle")}</h2>
        {(dealsQuery.data ?? []).length === 0 ? <p>{t("dealsEmpty")}</p> : null}
        <ul className="flex flex-col gap-3">
          {(dealsQuery.data ?? []).map((deal) => (
            <li key={deal.id} className="rounded-md border p-3">
              <p>
                {t("dealItemPrice")}: {formatMinor(deal.itemPriceMinor, i18n.language)}
              </p>
              <p>
                {t("dealFee")}: {formatMinor(deal.feeMinor, i18n.language)}
              </p>
              <p>
                {t("dealDeliveryDate", {
                  date: formatDateOnly(deal.deliveryDate, i18n.language),
                })}
              </p>
              <p>{t(`dealStatus.${deal.status}`)}</p>
              {deal.orderId ? (
                <Link className="underline" to={`/orders/${deal.orderId}`}>
                  {t("dealOpenOrder")}
                </Link>
              ) : null}
              {deal.status === "PENDING" &&
              user.id === conversationQuery.data.customerId ? (
                <div className="mt-2 flex flex-col gap-2">
                  <p className="text-sm">{t("dealAcceptWarning")}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      disabled={acceptMutation.isPending}
                      onClick={() => acceptMutation.mutate(deal.id)}
                    >
                      {t("dealAccept")}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={declineMutation.isPending}
                      onClick={() => declineMutation.mutate(deal.id)}
                    >
                      {t("dealDecline")}
                    </Button>
                  </div>
                  {acceptMutation.isError &&
                  acceptMutation.error instanceof ApiError &&
                  acceptMutation.error.code === "INSUFFICIENT_BALANCE" ? (
                    <p>
                      {t("dealTopUpFirst")}{" "}
                      <Link className="underline" to="/wallet">
                        {t("navWallet")}
                      </Link>
                    </p>
                  ) : null}
                </div>
              ) : null}
              {deal.status === "PENDING" &&
              user.id === conversationQuery.data.travellerId ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={withdrawMutation.isPending}
                  onClick={() => withdrawMutation.mutate(deal.id)}
                >
                  {t("dealWithdraw")}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
        {user.id === conversationQuery.data.travellerId ? (
          <form className="flex flex-col gap-2" onSubmit={onPropose}>
            <label className="flex flex-col gap-1">
              {t("dealItemPriceEgp")}
              <input
                className="rounded-md border px-3 py-2"
                type="number"
                min="0.01"
                step="0.01"
                value={itemPrice}
                onChange={(event) => setItemPrice(event.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1">
              {t("dealFeeEgp")}
              <input
                className="rounded-md border px-3 py-2"
                type="number"
                min="0"
                step="0.01"
                value={fee}
                onChange={(event) => setFee(event.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1">
              {t("dealDeliveryDateLabel")}
              <input
                className="rounded-md border px-3 py-2"
                type="date"
                value={deliveryDate}
                onChange={(event) => setDeliveryDate(event.target.value)}
              />
            </label>
            <Button type="submit" disabled={proposeMutation.isPending}>
              {t("dealSend")}
            </Button>
          </form>
        ) : null}
        {dealErrorCode ? (
          <p className="text-sm text-destructive">{t(`errors.${dealErrorCode}`)}</p>
        ) : null}
      </section>
      {messagesQuery.data?.length === 0 ? <p>{t("chatNoMessages")}</p> : null}
      <ul className="flex flex-col gap-2">
        {(messagesQuery.data ?? []).map((message) => (
          <li key={message.id} className="rounded-lg border p-3">
            <p dir="auto">{message.body}</p>
          </li>
        ))}
      </ul>
      <form className="flex flex-col gap-2" onSubmit={onSubmit}>
        <label className="flex flex-col gap-1">
          {t("chatMessageLabel")}
          <textarea
            className="min-h-20 rounded-md border px-3 py-2"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            dir="auto"
          />
        </label>
        <Button type="submit" disabled={sendMutation.isPending}>
          {t("chatSend")}
        </Button>
      </form>
      {sendMutation.isError ? (
        <p className="text-sm text-destructive">
          {t(
            `errors.${
              sendMutation.error instanceof ApiError
                ? sendMutation.error.code
                : "UNKNOWN"
            }`,
          )}
        </p>
      ) : null}
    </section>
  );
}
