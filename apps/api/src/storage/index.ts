import type { ApiEnv } from "@bringit/shared";
import { CloudinaryStorageProvider } from "./cloudinary.js";
import {
  resolveCloudinaryConfig,
  resolveStorageProvider,
} from "./cloudinary-config.js";
import { LocalStorageProvider } from "./local.js";
import type { StorageProvider } from "./types.js";

export type { StorageProvider, StoredObjectKind } from "./types.js";
export { decryptBuffer, encryptBuffer, parseEncryptionKey } from "./crypto.js";
export {
  detectStoredImageMime,
  MAX_IMAGE_BYTES,
  normalizeIdImage,
} from "./images.js";
export { LocalStorageProvider, verifyLocalSignature } from "./local.js";

export function createStorageProvider(env: ApiEnv): StorageProvider {
  if (resolveStorageProvider(env) === "cloudinary") {
    return new CloudinaryStorageProvider(resolveCloudinaryConfig(env));
  }
  return new LocalStorageProvider(env);
}
