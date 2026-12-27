import { randomUUID } from "node:crypto";
import type {
  AdminVerificationDetail,
  AdminVerificationSummary,
  ApiEnv,
  VerificationFileType,
  VerificationMe,
} from "@bringit/shared";
import { HttpError } from "../../http/errors.js";
import {
  decryptBuffer,
  detectStoredImageMime,
  encryptBuffer,
  normalizeIdImage,
  parseEncryptionKey,
  type StorageProvider,
} from "../../storage/index.js";
import type { UserRecord } from "../auth/auth.repository.js";
import {
  createFileView,
  createVerification,
  fileKeyForType,
  findActiveVerification,
  findLatestVerification,
  findVerificationById,
  findVerificationWithUser,
  listExpiredVerifications,
  listFileViews,
  listVerificationsForAdmin,
  markVerificationFilesDeleted,
  updateVerificationReview,
  type VerificationRecord,
  type VerificationWithUser,
} from "./verification.repository.js";

type UploadFiles = {
  idFront: Buffer;
  idBack: Buffer;
  selfie: Buffer;
};

function asIso(value: Date | string | null): string | null {
  if (!value) {
    return null;
  }
  return (value instanceof Date ? value : new Date(value)).toISOString();
}

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const record = error as {
    code?: string;
    sqlState?: string;
    message?: string;
    cause?: unknown;
  };
  return (
    record.code === "23505" ||
    record.sqlState === "23505" ||
    record.message?.includes("id_verifications_one_active") === true ||
    isUniqueViolation(record.cause)
  );
}

function toMe(
  latest: VerificationRecord | null,
  approved: boolean,
): VerificationMe {
  if (!latest) {
    return {
      verified: false,
      status: "NONE",
      rejectionReason: null,
      createdAt: null,
      reviewedAt: null,
      filesDeletedAt: null,
    };
  }
  return {
    verified: approved,
    status: latest.status,
    rejectionReason: latest.rejection_reason,
    createdAt: asIso(latest.created_at),
    reviewedAt: asIso(latest.reviewed_at),
    filesDeletedAt: asIso(latest.files_deleted_at),
  };
}

function toSummary(row: VerificationWithUser): AdminVerificationSummary {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user.name,
    userEmail: row.user.email,
    status: row.status,
    rejectionReason: row.rejection_reason,
    createdAt: asIso(row.created_at)!,
    reviewedAt: asIso(row.reviewed_at),
    filesDeletedAt: asIso(row.files_deleted_at),
  };
}

async function storeEncrypted(
  storage: StorageProvider,
  env: ApiEnv,
  plain: Buffer,
): Promise<string> {
  const key = randomUUID();
  const encrypted = encryptBuffer(plain, parseEncryptionKey(env.FILE_ENCRYPTION_KEY));
  await storage.put(key, encrypted, "id");
  return key;
}

async function deleteStored(
  storage: StorageProvider,
  keys: Array<string | null>,
): Promise<void> {
  await Promise.all(
    keys.filter((key): key is string => Boolean(key)).map((key) => storage.delete(key, "id")),
  );
}

export async function getMyVerification(user: UserRecord): Promise<VerificationMe> {
  const [latest, approved] = await Promise.all([
    findLatestVerification(user.id),
    findActiveVerification(user.id),
  ]);
  return toMe(latest, approved?.status === "APPROVED");
}

export async function submitVerification(
  user: UserRecord,
  consented: boolean,
  files: UploadFiles,
  env: ApiEnv,
  storage: StorageProvider,
): Promise<VerificationMe> {
  if (!consented) {
    throw new HttpError(400, "CONSENT_REQUIRED");
  }

  const active = await findActiveVerification(user.id);
  if (active?.status === "PENDING") {
    throw new HttpError(409, "VERIFICATION_PENDING");
  }
  if (active?.status === "APPROVED") {
    throw new HttpError(409, "ALREADY_VERIFIED");
  }

  const [idFront, idBack, selfie] = await Promise.all([
    normalizeIdImage(files.idFront),
    normalizeIdImage(files.idBack),
    normalizeIdImage(files.selfie),
  ]);

  const storedKeys: string[] = [];
  try {
    const idFrontKey = await storeEncrypted(storage, env, idFront);
    storedKeys.push(idFrontKey);
    const idBackKey = await storeEncrypted(storage, env, idBack);
    storedKeys.push(idBackKey);
    const selfieKey = await storeEncrypted(storage, env, selfie);
    storedKeys.push(selfieKey);

    await createVerification({
      user_id: user.id,
      id_front_key: idFrontKey,
      id_back_key: idBackKey,
      selfie_key: selfieKey,
      consented_at: new Date(),
    });
  } catch (error) {
    await deleteStored(storage, storedKeys);
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "VERIFICATION_PENDING");
    }
    throw error;
  }

  return getMyVerification(user);
}

export async function listAdminVerifications(): Promise<AdminVerificationSummary[]> {
  const rows = await listVerificationsForAdmin();
  return rows.map(toSummary);
}

export async function getAdminVerification(
  id: string,
): Promise<AdminVerificationDetail> {
  const row = await findVerificationWithUser(id);
  if (!row) {
    throw new HttpError(404, "VERIFICATION_NOT_FOUND");
  }
  const views = await listFileViews(id);
  return {
    ...toSummary(row),
    views: views.map((view) => ({
      id: view.id,
      adminId: view.admin_id,
      fileType: view.file_type,
      viewedAt: asIso(view.viewed_at)!,
    })),
  };
}

export async function streamAdminVerificationFile(
  admin: UserRecord,
  verificationId: string,
  fileType: VerificationFileType,
  env: ApiEnv,
  storage: StorageProvider,
): Promise<{ body: Buffer; mime: "image/jpeg" | "image/png" }> {
  const verification = await findVerificationById(verificationId);
  if (!verification) {
    throw new HttpError(404, "VERIFICATION_NOT_FOUND");
  }
  if (verification.files_deleted_at) {
    throw new HttpError(404, "FILES_DELETED");
  }
  const key = fileKeyForType(verification, fileType);
  if (!key) {
    throw new HttpError(404, "FILES_DELETED");
  }

  const encrypted = await storage.get(key, "id");
  const body = decryptBuffer(encrypted, parseEncryptionKey(env.FILE_ENCRYPTION_KEY));
  await createFileView({
    verification_id: verification.id,
    admin_id: admin.id,
    file_type: fileType,
  });
  return { body, mime: detectStoredImageMime(body) };
}

async function reviewVerification(
  admin: UserRecord,
  id: string,
  nextStatus: "APPROVED" | "REJECTED" | "REVOKED",
  reason: string | null,
): Promise<AdminVerificationDetail> {
  const current = await findVerificationById(id);
  if (!current) {
    throw new HttpError(404, "VERIFICATION_NOT_FOUND");
  }

  if (nextStatus === "REVOKED") {
    if (current.status !== "APPROVED") {
      throw new HttpError(409, "INVALID_VERIFICATION_STATE");
    }
  } else if (current.status !== "PENDING") {
    throw new HttpError(409, "INVALID_VERIFICATION_STATE");
  }

  const updated = await updateVerificationReview(id, {
    status: nextStatus,
    reviewed_at: new Date(),
    reviewed_by: admin.id,
    rejection_reason: reason,
  });
  if (!updated) {
    throw new HttpError(404, "VERIFICATION_NOT_FOUND");
  }
  return getAdminVerification(id);
}

export async function approveVerification(
  admin: UserRecord,
  id: string,
): Promise<AdminVerificationDetail> {
  return reviewVerification(admin, id, "APPROVED", null);
}

export async function rejectVerification(
  admin: UserRecord,
  id: string,
  reason: string,
): Promise<AdminVerificationDetail> {
  return reviewVerification(admin, id, "REJECTED", reason);
}

export async function revokeVerification(
  admin: UserRecord,
  id: string,
  reason: string,
): Promise<AdminVerificationDetail> {
  return reviewVerification(admin, id, "REVOKED", reason);
}

export async function deleteExpiredVerificationFiles(
  storage: StorageProvider,
  now = new Date(),
): Promise<number> {
  const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const expired = await listExpiredVerifications(cutoff);
  let deleted = 0;
  for (const verification of expired) {
    await deleteStored(storage, [
      verification.id_front_key,
      verification.id_back_key,
      verification.selfie_key,
    ]);
    await markVerificationFilesDeleted(verification.id, now);
    deleted += 1;
  }
  return deleted;
}
