import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/features/auth/auth-context";
import { listOrders } from "@/lib/api";

function formatMinor(amountMinor: number, language: string): string {
  return new Intl.NumberFormat(language, {
    style: "currency",
    currency: "EGP",
  }).format(amountMinor / 100);
}

export function OrdersPage() {
  const { t, i18n } = useTranslation();
  const { user, loading } = useAuth();
  const ordersQuery = useQuery({
    queryKey: ["orders"],
    enabled: Boolean(user),
    queryFn: listOrders,
  });

  if (loading) {
    return <p>{t("authLoading")}</p>;
  }
  if (!user) {
    return <p>{t("ordersLoginRequired")}</p>;
  }
  if (ordersQuery.isPending) {
    return <p>{t("ordersLoading")}</p>;
  }
  if (ordersQuery.isError) {
    return <p>{t("ordersLoadError")}</p>;
  }
  if (ordersQuery.data.length === 0) {
    return <p>{t("ordersEmpty")}</p>;
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">{t("ordersTitle")}</h1>
      <ul className="flex flex-col gap-2">
        {ordersQuery.data.map((order) => (
          <li key={order.id} className="rounded-lg border p-3">
            <Link className="underline" to={`/orders/${order.id}`} dir="auto">
              {order.requestTitle}
            </Link>
            <p>
              {t(`orderStatus.${order.status}`)} ·{" "}
              {formatMinor(order.totalMinor, i18n.language)}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
