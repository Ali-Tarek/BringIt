import { useState } from "react";
import { Route, Routes, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import type { Locale } from "@bringit/shared";
import { AppFooter } from "@/components/AppFooter";
import { AppHeader } from "@/components/AppHeader";
import { DirectionProvider } from "@/components/ui/direction";
import { AdminDisputesPage } from "@/features/admin/AdminDisputesPage";
import { AdminVerificationsPage } from "@/features/admin/AdminVerificationsPage";
import { AdminWithdrawalsPage } from "@/features/admin/AdminWithdrawalsPage";
import { LoginPage } from "@/features/auth/LoginPage";
import { RegisterPage } from "@/features/auth/RegisterPage";
import { ChatListPage, ChatThreadPage } from "@/features/chat/ChatPage";
import { LandingPage } from "@/features/landing/LandingPage";
import { OrderPage } from "@/features/orders/OrderPage";
import { OrdersPage } from "@/features/orders/OrdersPage";
import { NewRequestPage } from "@/features/requests/NewRequestPage";
import { RequestDetailPage } from "@/features/requests/RequestDetailPage";
import { RequestsPage } from "@/features/requests/RequestsPage";
import { VerificationPage } from "@/features/verification/VerificationPage";
import { WalletPage, WalletReturnPage } from "@/features/wallet/WalletPage";
import { directionFor, readStoredLocale } from "@/i18n";

function AppRoutes() {
  const location = useLocation();
  const isLanding = location.pathname === "/";

  return (
    <main
      id="main"
      className={
        isLanding
          ? "flex-1"
          : "mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-8"
      }
    >
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/requests" element={<RequestsPage />} />
        <Route path="/requests/new" element={<NewRequestPage />} />
        <Route path="/requests/:id" element={<RequestDetailPage />} />
        <Route path="/chat" element={<ChatListPage />} />
        <Route path="/chat/:id" element={<ChatThreadPage />} />
        <Route path="/orders" element={<OrdersPage />} />
        <Route path="/orders/:id" element={<OrderPage />} />
        <Route path="/wallet" element={<WalletPage />} />
        <Route path="/wallet/return" element={<WalletReturnPage />} />
        <Route path="/verification" element={<VerificationPage />} />
        <Route path="/admin/verifications" element={<AdminVerificationsPage />} />
        <Route
          path="/admin/verifications/:id"
          element={<AdminVerificationsPage />}
        />
        <Route path="/admin/disputes" element={<AdminDisputesPage />} />
        <Route path="/admin/withdrawals" element={<AdminWithdrawalsPage />} />
      </Routes>
    </main>
  );
}

export default function App() {
  const { t } = useTranslation();
  const [locale, setLocale] = useState<Locale>(readStoredLocale);

  return (
    <DirectionProvider direction={directionFor(locale)}>
      <div className="flex min-h-svh flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-card focus:px-3 focus:py-2"
        >
          {t("skipToContent")}
        </a>
        <AppHeader onLocaleChange={setLocale} />
        <AppRoutes />
        <AppFooter />
      </div>
    </DirectionProvider>
  );
}
