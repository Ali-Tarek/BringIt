import { Router } from "express";
import type { ApiEnv } from "@bringit/shared";
import { asyncHandler } from "../../http/async-handler.js";
import { HttpError } from "../../http/errors.js";
import {
  detectStoredImageMime,
  LocalStorageProvider,
  verifyLocalSignature,
  type StorageProvider,
} from "../../storage/index.js";

export function createStorageRouter(
  env: ApiEnv,
  storage: StorageProvider,
): Router {
  const router = Router();

  router.get(
    "/storage/signed",
    asyncHandler(async (req, res) => {
      if (!(storage instanceof LocalStorageProvider)) {
        throw new HttpError(404, "NOT_FOUND");
      }
      const kind = req.query.kind;
      const key = req.query.key;
      const expiresAt = Number(req.query.expiresAt);
      const signature = req.query.signature;
      if (
        kind !== "receipt" ||
        typeof key !== "string" ||
        typeof signature !== "string"
      ) {
        throw new HttpError(403, "FORBIDDEN");
      }
      if (
        !verifyLocalSignature(
          env.FILE_ENCRYPTION_KEY,
          "receipt",
          key,
          expiresAt,
          signature,
        )
      ) {
        throw new HttpError(403, "FORBIDDEN");
      }
      const body = await storage.get(key, "receipt");
      res.setHeader("Content-Type", detectStoredImageMime(body));
      res.setHeader("Cache-Control", "private, max-age=60");
      res.send(body);
    }),
  );

  return router;
}
