import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import {
  BadgeCheck,
  Camera,
  Clock3,
  CreditCard,
  ImagePlus,
  ShieldAlert,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import type { VerificationStatus } from "@bringit/shared";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";
import { ApiError, getMyVerification, submitVerification } from "@/lib/api";

function statusTone(status: VerificationStatus): string {
  if (status === "APPROVED") {
    return "bg-secondary text-primary";
  }
  if (status === "PENDING") {
    return "bg-accent text-accent-foreground";
  }
  if (status === "REJECTED" || status === "REVOKED") {
    return "bg-destructive/10 text-destructive";
  }
  return "bg-muted text-muted-foreground";
}

function StatusIcon({ status }: { status: VerificationStatus }) {
  if (status === "APPROVED") {
    return <BadgeCheck className="size-6" aria-hidden="true" />;
  }
  if (status === "PENDING") {
    return <Clock3 className="size-6" aria-hidden="true" />;
  }
  if (status === "REJECTED" || status === "REVOKED") {
    return <ShieldAlert className="size-6" aria-hidden="true" />;
  }
  return <ShieldCheck className="size-6" aria-hidden="true" />;
}

type FileTileProps = {
  label: string;
  hint: string;
  file: File | null;
  accept: string;
  capture?: "user";
  icon: typeof CreditCard;
  onChange: (file: File | null) => void;
};

function FileTile({
  label,
  hint,
  file,
  accept,
  capture,
  icon: Icon,
  onChange,
}: FileTileProps) {
  const inputId = useId();

  return (
    <label
      htmlFor={inputId}
      className={`flex cursor-pointer flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm transition hover:border-primary/40 ${
        file ? "border-primary/50" : "border-dashed border-border"
      }`}
    >
      <span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="font-semibold">{label}</span>
      <span className="text-sm text-muted-foreground" dir={file ? "auto" : undefined}>
        {hint}
      </span>
      <input
        id={inputId}
        className="sr-only"
        type="file"
        accept={accept}
        capture={capture}
        onChange={(event) => onChange(event.target.files?.[0] ?? null)}
      />
    </label>
  );
}

export function VerificationPage() {
  const { t } = useTranslation();
  const { user, loading } = useAuth();
  const queryClient = useQueryClient();
  const [consented, setConsented] = useState(false);
  const [idFront, setIdFront] = useState<File | null>(null);
  const [idBack, setIdBack] = useState<File | null>(null);
  const [selfie, setSelfie] = useState<File | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const verificationQuery = useQuery({
    queryKey: ["verification", "me"],
    enabled: Boolean(user),
    queryFn: getMyVerification,
  });

  const submitMutation = useMutation({
    mutationFn: submitVerification,
    onSuccess: async () => {
      setErrorCode(null);
      setIdFront(null);
      setIdBack(null);
      setSelfie(null);
      await queryClient.invalidateQueries({ queryKey: ["verification", "me"] });
    },
    onError: (error: unknown) => {
      setErrorCode(error instanceof ApiError ? error.code : "UNKNOWN");
    },
  });

  if (loading) {
    return (
      <section className="mx-auto flex w-full max-w-3xl flex-col gap-4">
        <p className="text-muted-foreground">{t("authLoading")}</p>
      </section>
    );
  }
  if (!user) {
    return (
      <section className="mx-auto flex w-full max-w-3xl flex-col gap-4 rounded-3xl border border-border bg-card p-6 shadow-sm">
        <h1 className="text-3xl font-extrabold">{t("verificationTitle")}</h1>
        <p>
          {t("verificationLoginRequired")}{" "}
          <Link className="font-semibold text-primary underline" to="/login">
            {t("navLogin")}
          </Link>
        </p>
      </section>
    );
  }

  const verification = verificationQuery.data;
  const canSubmit =
    verification?.status === "NONE" ||
    verification?.status === "REJECTED" ||
    verification?.status === "REVOKED";

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!consented || !idFront || !idBack || !selfie) {
      setErrorCode("VALIDATION_ERROR");
      return;
    }
    submitMutation.mutate({ consented, idFront, idBack, selfie });
  }

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-3">
        <p className="w-fit rounded-full bg-secondary px-3 py-1 text-sm font-semibold text-primary">
          {t("verificationEyebrow")}
        </p>
        <h1 className="text-3xl font-extrabold md:text-4xl">{t("verificationTitle")}</h1>
        <p className="max-w-2xl text-muted-foreground">{t("verificationIntro")}</p>
      </div>

      <p className="flex gap-3 rounded-2xl border border-warm/30 bg-accent p-4 text-sm text-accent-foreground">
        <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <span>{t("verificationSampleWarning")}</span>
      </p>

      {verificationQuery.isPending ? (
        <p className="text-muted-foreground">{t("verificationLoading")}</p>
      ) : null}
      {verificationQuery.isError ? (
        <p className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm">
          {t("verificationLoadError")}
        </p>
      ) : null}

      {verification ? (
        <article className="rounded-3xl border border-border bg-card p-5 shadow-sm">
          <div className="flex flex-wrap items-start gap-4">
            <span
              className={`flex size-12 shrink-0 items-center justify-center rounded-2xl ${statusTone(verification.status)}`}
            >
              <StatusIcon status={verification.status} />
            </span>
            <div className="min-w-0 flex-1">
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusTone(verification.status)}`}
              >
                {t(`verificationBadge.${verification.status}`)}
              </span>
              <p className="mt-2 font-medium">
                {t(`verificationStatus.${verification.status}`)}
              </p>
              {verification.rejectionReason ? (
                <p className="mt-2 text-sm text-muted-foreground" dir="auto">
                  {t("verificationRejectionReason", {
                    reason: verification.rejectionReason,
                  })}
                </p>
              ) : null}
            </div>
          </div>
        </article>
      ) : null}

      {canSubmit ? (
        <form
          className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-5 shadow-sm md:p-6"
          onSubmit={onSubmit}
        >
          <div>
            <h2 className="text-xl font-bold">{t("verificationCollectedTitle")}</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {t("verificationCollectedBody")}
            </p>
          </div>
          <label className="flex items-start gap-3 rounded-2xl border border-border bg-muted/40 p-4 text-sm">
            <input
              className="mt-1 size-4 accent-primary"
              type="checkbox"
              checked={consented}
              onChange={(event) => setConsented(event.target.checked)}
            />
            <span>{t("verificationConsent")}</span>
          </label>
          <div className="grid gap-3 sm:grid-cols-3">
            <FileTile
              label={t("verificationIdFront")}
              hint={
                idFront
                  ? t("verificationImageChosen", { name: idFront.name })
                  : t("verificationChooseImage")
              }
              file={idFront}
              accept="image/jpeg,image/png"
              icon={CreditCard}
              onChange={setIdFront}
            />
            <FileTile
              label={t("verificationIdBack")}
              hint={
                idBack
                  ? t("verificationImageChosen", { name: idBack.name })
                  : t("verificationChooseImage")
              }
              file={idBack}
              accept="image/jpeg,image/png"
              icon={ImagePlus}
              onChange={setIdBack}
            />
            <FileTile
              label={t("verificationSelfie")}
              hint={
                selfie
                  ? t("verificationImageChosen", { name: selfie.name })
                  : t("verificationChooseImage")
              }
              file={selfie}
              accept="image/*"
              capture="user"
              icon={Camera}
              onChange={setSelfie}
            />
          </div>
          {errorCode ? (
            <p className="text-sm text-destructive">{t(`errors.${errorCode}`)}</p>
          ) : null}
          <Button
            type="submit"
            className="h-11 w-full sm:w-auto sm:self-start"
            disabled={submitMutation.isPending}
          >
            {t("verificationSubmit")}
          </Button>
        </form>
      ) : verification?.status === "APPROVED" ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <UserRound className="size-4 text-primary" aria-hidden="true" />
          {t("signedInAs", { name: user.name })}
        </p>
      ) : null}
    </section>
  );
}
