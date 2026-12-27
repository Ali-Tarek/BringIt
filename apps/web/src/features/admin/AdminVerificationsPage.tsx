import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { BadgeCheck, Clock3, ShieldAlert, UserRound } from "lucide-react";
import type { VerificationFileType } from "@bringit/shared";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";
import {
  ApiError,
  approveVerification,
  fetchAdminVerificationFile,
  getAdminVerification,
  listAdminVerifications,
  rejectVerification,
  revokeVerification,
} from "@/lib/api";

const FILE_TYPES: VerificationFileType[] = ["id_front", "id_back", "selfie"];

function adminStatusTone(
  status: "PENDING" | "APPROVED" | "REJECTED" | "REVOKED",
): string {
  if (status === "APPROVED") {
    return "bg-secondary text-primary";
  }
  if (status === "PENDING") {
    return "bg-accent text-accent-foreground";
  }
  return "bg-destructive/10 text-destructive";
}

function useAdminFileUrls(verificationId: string | undefined, enabled: boolean) {
  const [urls, setUrls] = useState<Partial<Record<VerificationFileType, string>>>(
    {},
  );
  const [errorCode, setErrorCode] = useState<string | null>(null);

  useEffect(() => {
    if (!verificationId || !enabled) {
      return;
    }
    let cancelled = false;
    const created: string[] = [];

    async function load() {
      try {
        const next: Partial<Record<VerificationFileType, string>> = {};
        for (const fileType of FILE_TYPES) {
          const blob = await fetchAdminVerificationFile(verificationId!, fileType);
          const url = URL.createObjectURL(blob);
          created.push(url);
          next[fileType] = url;
        }
        if (!cancelled) {
          setUrls(next);
          setErrorCode(null);
        }
      } catch (error) {
        if (!cancelled) {
          setErrorCode(error instanceof ApiError ? error.code : "UNKNOWN");
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
      for (const url of created) {
        URL.revokeObjectURL(url);
      }
    };
  }, [enabled, verificationId]);

  return { urls, errorCode };
}

export function AdminVerificationsPage() {
  const { t, i18n } = useTranslation();
  const { user, loading } = useAuth();
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: ["admin", "verifications"],
    enabled: Boolean(user?.isAdmin),
    queryFn: listAdminVerifications,
  });

  const detailQuery = useQuery({
    queryKey: ["admin", "verifications", id],
    enabled: Boolean(user?.isAdmin && id),
    queryFn: () => getAdminVerification(id!),
  });

  const filesAvailable = Boolean(
    detailQuery.data && !detailQuery.data.filesDeletedAt,
  );
  const { urls, errorCode: fileError } = useAdminFileUrls(id, filesAvailable);

  useEffect(() => {
    if (id && Object.keys(urls).length === FILE_TYPES.length) {
      void queryClient.invalidateQueries({
        queryKey: ["admin", "verifications", id],
      });
    }
  }, [id, queryClient, urls]);

  const decision = useMutation({
    mutationFn: async (action: "approve" | "reject" | "revoke") => {
      if (!id) {
        throw new ApiError(400, "VALIDATION_ERROR");
      }
      if (action === "approve") {
        return approveVerification(id);
      }
      if (!reason.trim()) {
        throw new ApiError(400, "VALIDATION_ERROR");
      }
      return action === "reject"
        ? rejectVerification(id, reason.trim())
        : revokeVerification(id, reason.trim());
    },
    onSuccess: async () => {
      setReason("");
      setErrorCode(null);
      await queryClient.invalidateQueries({ queryKey: ["admin", "verifications"] });
    },
    onError: (error: unknown) => {
      setErrorCode(error instanceof ApiError ? error.code : "UNKNOWN");
    },
  });

  if (loading) {
    return <p className="text-muted-foreground">{t("authLoading")}</p>;
  }
  if (!user) {
    return (
      <section className="rounded-3xl border border-border bg-card p-6 shadow-sm">
        <p>
          {t("verificationLoginRequired")}{" "}
          <Link className="font-semibold text-primary underline" to="/login">
            {t("navLogin")}
          </Link>
        </p>
      </section>
    );
  }
  if (!user.isAdmin) {
    return (
      <p className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4">
        {t("errors.FORBIDDEN")}
      </p>
    );
  }

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <p className="w-fit rounded-full bg-secondary px-3 py-1 text-sm font-semibold text-primary">
          {t("verificationEyebrow")}
        </p>
        <h1 className="text-3xl font-extrabold md:text-4xl">
          {t("adminVerificationsTitle")}
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          {t("adminVerificationsIntro")}
        </p>
      </div>

      {listQuery.isPending ? (
        <p className="text-muted-foreground">{t("adminVerificationsLoading")}</p>
      ) : null}
      {listQuery.isError ? (
        <p className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4">
          {t("adminVerificationsLoadError")}
        </p>
      ) : null}
      {listQuery.data?.length === 0 ? (
        <p className="rounded-3xl border border-border bg-card p-6 text-muted-foreground shadow-sm">
          {t("adminVerificationsEmpty")}
        </p>
      ) : null}
      <ul className="grid gap-3">
        {listQuery.data?.map((item) => (
          <li key={item.id}>
            <button
              className={`flex w-full items-center gap-3 rounded-2xl border bg-card p-4 text-start shadow-sm transition hover:border-primary/30 hover:shadow-md ${
                item.id === id ? "border-primary/50" : "border-border"
              }`}
              type="button"
              onClick={() => void navigate(`/admin/verifications/${item.id}`)}
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary text-primary">
                <UserRound className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 font-semibold" dir="auto">
                {item.userName}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${adminStatusTone(item.status)}`}
              >
                {item.status === "APPROVED" ? (
                  <BadgeCheck className="size-3.5" aria-hidden="true" />
                ) : item.status === "PENDING" ? (
                  <Clock3 className="size-3.5" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="size-3.5" aria-hidden="true" />
                )}
                {t(`adminVerificationStatus.${item.status}`)}
              </span>
            </button>
          </li>
        ))}
      </ul>

      {id ? (
        <div className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-5 shadow-sm md:p-6">
          {detailQuery.isPending ? (
            <p className="text-muted-foreground">{t("adminVerificationDetailLoading")}</p>
          ) : null}
          {detailQuery.isError ? <p>{t("adminVerificationDetailError")}</p> : null}
          {detailQuery.data ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-bold" dir="auto">
                    {detailQuery.data.userName}
                  </p>
                  <p className="text-sm text-muted-foreground" dir="auto">
                    {detailQuery.data.userEmail}
                  </p>
                </div>
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${adminStatusTone(detailQuery.data.status)}`}
                >
                  {t(`adminVerificationStatus.${detailQuery.data.status}`)}
                </span>
              </div>
              {detailQuery.data.filesDeletedAt ? (
                <p className="text-muted-foreground">
                  {t("adminVerificationFilesDeleted")}
                </p>
              ) : (
                <div className="grid gap-3 md:grid-cols-3">
                  {FILE_TYPES.map((fileType) => (
                    <figure
                      key={fileType}
                      className="flex flex-col gap-2 rounded-2xl border border-border bg-muted/30 p-3"
                    >
                      <figcaption className="text-sm font-semibold">
                        {t(`verificationFile.${fileType}`)}
                      </figcaption>
                      {urls[fileType] ? (
                        <img
                          alt={t(`verificationFile.${fileType}`)}
                          className="w-full rounded-xl border border-border bg-card object-contain"
                          src={urls[fileType]}
                        />
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          {t("adminVerificationImageLoading")}
                        </p>
                      )}
                    </figure>
                  ))}
                </div>
              )}
              {fileError ? (
                <p className="text-sm text-destructive">{t(`errors.${fileError}`)}</p>
              ) : null}

              {detailQuery.data.status === "PENDING" ||
              detailQuery.data.status === "APPROVED" ? (
                <label className="flex flex-col gap-1 text-sm font-medium">
                  {t("adminVerificationReason")}
                  <textarea
                    className="rounded-xl border border-input bg-background px-3 py-2 font-normal"
                    dir="auto"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                  />
                </label>
              ) : null}

              <div className="flex flex-wrap gap-2">
                {detailQuery.data.status === "PENDING" ? (
                  <>
                    <Button
                      type="button"
                      className="h-11 px-4"
                      onClick={() => decision.mutate("approve")}
                      disabled={decision.isPending}
                    >
                      {t("adminVerificationApprove")}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 px-4"
                      onClick={() => decision.mutate("reject")}
                      disabled={decision.isPending}
                    >
                      {t("adminVerificationReject")}
                    </Button>
                  </>
                ) : null}
                {detailQuery.data.status === "APPROVED" ? (
                  <Button
                    type="button"
                    variant="destructive"
                    className="h-11 px-4"
                    onClick={() => decision.mutate("revoke")}
                    disabled={decision.isPending}
                  >
                    {t("adminVerificationRevoke")}
                  </Button>
                ) : null}
              </div>
              {errorCode ? (
                <p className="text-sm text-destructive">{t(`errors.${errorCode}`)}</p>
              ) : null}

              <div className="rounded-2xl border border-border bg-muted/30 p-4">
                <h2 className="font-semibold">{t("adminVerificationViewLog")}</h2>
                {detailQuery.data.views.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">
                    {t("adminVerificationViewLogEmpty")}
                  </p>
                ) : (
                  <ul className="mt-2 flex flex-col gap-1 text-sm">
                    {detailQuery.data.views.map((view) => (
                      <li key={view.id}>
                        {t("adminVerificationViewLogEntry", {
                          file: t(`verificationFile.${view.fileType}`),
                          time: new Intl.DateTimeFormat(i18n.language, {
                            dateStyle: "medium",
                            timeStyle: "short",
                          }).format(new Date(view.viewedAt)),
                        })}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
