import type { VerificationFileType } from "@bringit/shared";
import { db } from "../../prisma/db.js";

export type QueryClient = {
  orm: typeof db.orm;
};

export type VerificationRecord = {
  id: string;
  user_id: string;
  id_front_key: string | null;
  id_back_key: string | null;
  selfie_key: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "REVOKED";
  rejection_reason: string | null;
  consented_at: Date;
  created_at: Date;
  reviewed_at: Date | null;
  reviewed_by: string | null;
  files_deleted_at: Date | null;
};

export type VerificationWithUser = VerificationRecord & {
  user: {
    id: string;
    name: string;
    email: string;
  };
};

export type FileViewRecord = {
  id: string;
  verification_id: string;
  admin_id: string;
  file_type: VerificationFileType;
  viewed_at: Date;
};

function client(tx?: QueryClient): QueryClient {
  return tx ?? db;
}

export async function findApprovedVerification(
  userId: string,
  tx?: QueryClient,
): Promise<VerificationRecord | null> {
  return client(tx)
    .orm.public.id_verifications.where({ user_id: userId, status: "APPROVED" })
    .first();
}

export async function findActiveVerification(
  userId: string,
  tx?: QueryClient,
): Promise<VerificationRecord | null> {
  return client(tx)
    .orm.public.id_verifications.where((row) =>
      row.user_id.eq(userId),
    )
    .where((row) => row.status.in(["PENDING", "APPROVED"]))
    .first();
}

export async function findLatestVerification(
  userId: string,
  tx?: QueryClient,
): Promise<VerificationRecord | null> {
  return client(tx)
    .orm.public.id_verifications.where({ user_id: userId })
    .orderBy((row) => row.created_at.desc())
    .first();
}

export async function findVerificationById(
  id: string,
  tx?: QueryClient,
): Promise<VerificationRecord | null> {
  return client(tx).orm.public.id_verifications.where({ id }).first();
}

export async function findVerificationWithUser(
  id: string,
  tx?: QueryClient,
): Promise<VerificationWithUser | null> {
  return client(tx)
    .orm.public.id_verifications.where({ id })
    .include("user")
    .first();
}

export async function listVerificationsForAdmin(
  tx?: QueryClient,
): Promise<VerificationWithUser[]> {
  return client(tx)
    .orm.public.id_verifications.include("user")
    .orderBy((row) => row.created_at.desc())
    .all();
}

export async function createVerification(
  input: {
    user_id: string;
    id_front_key: string;
    id_back_key: string;
    selfie_key: string;
    consented_at: Date;
  },
  tx?: QueryClient,
): Promise<VerificationRecord> {
  return client(tx).orm.public.id_verifications.create({
    ...input,
    status: "PENDING",
  });
}

export async function updateVerificationReview(
  id: string,
  input: {
    status: "APPROVED" | "REJECTED" | "REVOKED";
    reviewed_at: Date;
    reviewed_by: string;
    rejection_reason: string | null;
  },
  tx?: QueryClient,
): Promise<VerificationRecord | null> {
  return client(tx)
    .orm.public.id_verifications.where({ id })
    .updateFirst(input);
}

export async function markVerificationFilesDeleted(
  id: string,
  deletedAt: Date,
  tx?: QueryClient,
): Promise<void> {
  await client(tx).orm.public.id_verifications.where({ id }).updateFirst({
    id_front_key: null,
    id_back_key: null,
    selfie_key: null,
    files_deleted_at: deletedAt,
  });
}

export async function listExpiredVerifications(
  cutoff: Date,
  tx?: QueryClient,
): Promise<VerificationRecord[]> {
  return client(tx)
    .orm.public.id_verifications.where({ files_deleted_at: null })
    .where((row) => row.status.in(["APPROVED", "REJECTED", "REVOKED"]))
    .where((row) => row.reviewed_at.lte(cutoff))
    .all();
}

export async function createFileView(
  input: {
    verification_id: string;
    admin_id: string;
    file_type: VerificationFileType;
  },
  tx?: QueryClient,
): Promise<FileViewRecord> {
  return client(tx).orm.public.verification_file_views.create(input);
}

export async function listFileViews(
  verificationId: string,
  tx?: QueryClient,
): Promise<FileViewRecord[]> {
  return client(tx)
    .orm.public.verification_file_views.where({ verification_id: verificationId })
    .orderBy((row) => row.viewed_at.desc())
    .all();
}

export async function withTransaction<T>(
  fn: (tx: QueryClient) => Promise<T>,
): Promise<T> {
  return db.transaction((tx) => fn(tx));
}

export function fileKeyForType(
  verification: VerificationRecord,
  fileType: VerificationFileType,
): string | null {
  if (fileType === "id_front") {
    return verification.id_front_key;
  }
  if (fileType === "id_back") {
    return verification.id_back_key;
  }
  return verification.selfie_key;
}
