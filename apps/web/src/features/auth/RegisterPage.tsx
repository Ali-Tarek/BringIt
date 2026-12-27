import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { useAuth } from "./auth-context";
import { GoogleButton } from "./GoogleButton";

export function RegisterPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { register, loginWithGoogle, setPendingGoogleToken } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setErrorCode(null);
    try {
      await register(
        name,
        email,
        password,
        i18n.language === "ar" ? "ar" : "en",
      );
      void navigate("/");
    } catch (error) {
      setErrorCode(error instanceof ApiError ? error.code : "UNKNOWN");
    } finally {
      setSubmitting(false);
    }
  }

  async function onGoogle(idToken: string) {
    setErrorCode(null);
    try {
      await loginWithGoogle(
        idToken,
        i18n.language === "ar" ? "ar" : "en",
      );
      void navigate("/");
    } catch (error) {
      if (error instanceof ApiError && error.code === "GOOGLE_LINK_REQUIRED") {
        setPendingGoogleToken(idToken);
      }
      setErrorCode(error instanceof ApiError ? error.code : "UNKNOWN");
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">{t("registerTitle")}</h1>
      <GoogleButton onCredential={(token) => void onGoogle(token)} />
      <p className="text-sm text-muted-foreground">{t("orEmail")}</p>
      <form className="flex flex-col gap-3" onSubmit={(event) => void onSubmit(event)}>
        <label className="flex flex-col gap-1 text-sm">
          {t("name")}
          <input
            className="rounded-lg border bg-background px-3 py-2"
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t("email")}
          <input
            className="rounded-lg border bg-background px-3 py-2"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t("password")}
          <input
            className="rounded-lg border bg-background px-3 py-2"
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </label>
        {errorCode ? (
          <p className="text-sm text-destructive">{t(`errors.${errorCode}`)}</p>
        ) : null}
        <Button type="submit" disabled={submitting}>
          {t("submitRegister")}
        </Button>
      </form>
      <p>
        {t("hasAccount")}{" "}
        <Link className="underline" to="/login">
          {t("navLogin")}
        </Link>
      </p>
    </section>
  );
}
