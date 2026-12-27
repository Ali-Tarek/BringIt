import { createHash } from "node:crypto";
import type { CloudinaryConfig } from "./cloudinary-config.js";
import type { StorageProvider, StoredObjectKind } from "./types.js";

function resourceType(kind: StoredObjectKind): "raw" | "image" {
  return kind === "id" ? "raw" : "image";
}

function publicId(kind: StoredObjectKind, key: string): string {
  return kind === "id" ? `${key}.bin` : key;
}

function formatFor(kind: StoredObjectKind): string {
  return kind === "id" ? "bin" : "jpg";
}

function signParams(
  params: Record<string, string | number | boolean | undefined>,
  apiSecret: string,
): string {
  const payload = Object.keys(params)
    .filter((key) => params[key] !== undefined && params[key] !== "")
    .sort()
    .map((key) => `${key}=${String(params[key])}`)
    .join("&");
  return createHash("sha1").update(`${payload}${apiSecret}`).digest("hex");
}

export class CloudinaryStorageProvider implements StorageProvider {
  readonly config: CloudinaryConfig;

  constructor(config: CloudinaryConfig) {
    this.config = config;
  }

  private authHeader(): string {
    const token = Buffer.from(
      `${this.config.apiKey}:${this.config.apiSecret}`,
    ).toString("base64");
    return `Basic ${token}`;
  }

  async put(key: string, body: Buffer, kind: StoredObjectKind): Promise<void> {
    const form = new FormData();
    form.set("file", new Blob([new Uint8Array(body)]), publicId(kind, key));
    form.set("public_id", publicId(kind, key));
    form.set("type", "authenticated");
    form.set("overwrite", "false");

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${this.config.cloudName}/${resourceType(kind)}/upload`,
      {
        method: "POST",
        headers: { Authorization: this.authHeader() },
        body: form,
      },
    );
    if (!response.ok) {
      throw new Error(`Cloudinary upload failed with ${response.status}`);
    }
  }

  async get(key: string, kind: StoredObjectKind): Promise<Buffer> {
    const url = await this.createSignedUrl(key, kind, 60);
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Cloudinary download failed with ${response.status}`);
    }
    return Buffer.from(await response.arrayBuffer());
  }

  async delete(key: string, kind: StoredObjectKind): Promise<void> {
    const timestamp = Math.floor(Date.now() / 1000);
    const params = {
      public_id: publicId(kind, key),
      type: "authenticated",
      timestamp,
    };
    const form = new FormData();
    form.set("public_id", params.public_id);
    form.set("type", params.type);
    form.set("timestamp", String(timestamp));
    form.set("api_key", this.config.apiKey);
    form.set("signature", signParams(params, this.config.apiSecret));

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${this.config.cloudName}/${resourceType(kind)}/destroy`,
      { method: "POST", body: form },
    );
    if (!response.ok) {
      throw new Error(`Cloudinary delete failed with ${response.status}`);
    }
  }

  async createSignedUrl(
    key: string,
    kind: StoredObjectKind,
    expiresInSeconds: number,
  ): Promise<string> {
    const timestamp = Math.floor(Date.now() / 1000);
    const expiresAt = timestamp + expiresInSeconds;
    const params = {
      timestamp,
      public_id: publicId(kind, key),
      format: formatFor(kind),
      type: "authenticated",
      expires_at: expiresAt,
    };
    const signature = signParams(params, this.config.apiSecret);
    const query = new URLSearchParams({
      timestamp: String(timestamp),
      public_id: params.public_id,
      format: params.format,
      type: params.type,
      expires_at: String(expiresAt),
      signature,
      api_key: this.config.apiKey,
    });
    return `https://api.cloudinary.com/v1_1/${this.config.cloudName}/${resourceType(kind)}/download?${query.toString()}`;
  }
}
