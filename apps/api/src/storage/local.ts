import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ApiEnv } from "@bringit/shared";
import type { StorageProvider, StoredObjectKind } from "./types.js";

function signLocalUrl(
  secret: string,
  kind: StoredObjectKind,
  key: string,
  expiresAt: number,
): string {
  return createHmac("sha256", secret)
    .update(`${kind}:${key}:${expiresAt}`)
    .digest("hex");
}

export function verifyLocalSignature(
  secret: string,
  kind: StoredObjectKind,
  key: string,
  expiresAt: number,
  signature: string,
): boolean {
  if (!Number.isFinite(expiresAt) || expiresAt * 1000 < Date.now()) {
    return false;
  }
  const expected = signLocalUrl(secret, kind, key, expiresAt);
  const left = Buffer.from(expected, "hex");
  const right = Buffer.from(signature, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

export class LocalStorageProvider implements StorageProvider {
  readonly rootDir: string;
  readonly signingSecret: string;
  readonly publicBaseUrl: string;

  constructor(env: ApiEnv) {
    this.rootDir = path.resolve(env.LOCAL_STORAGE_DIR ?? "storage");
    this.signingSecret = env.FILE_ENCRYPTION_KEY;
    this.publicBaseUrl = "";
  }

  private filePath(kind: StoredObjectKind, key: string): string {
    if (!/^[A-Za-z0-9._/-]+$/.test(key) || key.includes("..")) {
      throw new Error("invalid storage key");
    }
    return path.join(this.rootDir, kind, key);
  }

  async put(key: string, body: Buffer, kind: StoredObjectKind): Promise<void> {
    const filePath = this.filePath(kind, key);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, body);
  }

  async get(key: string, kind: StoredObjectKind): Promise<Buffer> {
    return readFile(this.filePath(kind, key));
  }

  async delete(key: string, kind: StoredObjectKind): Promise<void> {
    try {
      await unlink(this.filePath(kind, key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
    }
  }

  async createSignedUrl(
    key: string,
    kind: StoredObjectKind,
    expiresInSeconds: number,
  ): Promise<string> {
    if (kind !== "receipt") {
      throw new Error("only receipts use signed URLs");
    }
    const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const signature = signLocalUrl(this.signingSecret, kind, key, expiresAt);
    const params = new URLSearchParams({
      kind,
      key,
      expiresAt: String(expiresAt),
      signature,
    });
    return `/storage/signed?${params.toString()}`;
  }
}
