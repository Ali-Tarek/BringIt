import type { ApiEnv } from "@bringit/shared";

export type CloudinaryConfig = {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
};

export function resolveStorageProvider(
  env: ApiEnv,
): "local" | "cloudinary" {
  return env.STORAGE_PROVIDER ?? (env.NODE_ENV === "production" ? "cloudinary" : "local");
}

export function resolveCloudinaryConfig(env: ApiEnv): CloudinaryConfig {
  if (env.CLOUDINARY_URL) {
    const parsed = new URL(env.CLOUDINARY_URL);
    const cloudName = parsed.hostname;
    const apiKey = decodeURIComponent(parsed.username);
    const apiSecret = decodeURIComponent(parsed.password);
    if (!cloudName || !apiKey || !apiSecret) {
      throw new Error("CLOUDINARY_URL is invalid");
    }
    return { cloudName, apiKey, apiSecret };
  }
  if (env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET) {
    return {
      cloudName: env.CLOUDINARY_CLOUD_NAME,
      apiKey: env.CLOUDINARY_API_KEY,
      apiSecret: env.CLOUDINARY_API_SECRET,
    };
  }
  throw new Error("Cloudinary credentials are missing");
}
