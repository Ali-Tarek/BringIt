import { Router } from "express";
import multer from "multer";
import {
  verificationDecisionBodySchema,
  verificationFileTypeSchema,
  type ApiEnv,
} from "@bringit/shared";
import { asyncHandler } from "../../http/async-handler.js";
import { HttpError } from "../../http/errors.js";
import { parseBody } from "../../http/validate.js";
import type { StorageProvider } from "../../storage/index.js";
import {
  createRequireAuth,
  requireAdmin,
  type AuthedRequest,
} from "../auth/auth.middleware.js";
import {
  approveVerification,
  getAdminVerification,
  getMyVerification,
  listAdminVerifications,
  rejectVerification,
  revokeVerification,
  streamAdminVerificationFile,
  submitVerification,
} from "./verification.service.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 3 },
});

function consentedValue(value: unknown): boolean {
  return value === true || value === "true" || value === "on" || value === "1";
}

function requiredFile(
  files: { [field: string]: Express.Multer.File[] } | undefined,
  field: string,
): Buffer {
  const file = files?.[field]?.[0];
  if (!file) {
    throw new HttpError(400, "VALIDATION_ERROR");
  }
  return file.buffer;
}

export function createVerificationRouter(
  env: ApiEnv,
  storage: StorageProvider,
): Router {
  const router = Router();
  const requireAuth = createRequireAuth(env);

  router.get(
    "/verifications/me",
    requireAuth,
    asyncHandler(async (req, res) => {
      res.json({
        verification: await getMyVerification((req as AuthedRequest).user),
      });
    }),
  );

  router.post(
    "/verifications/me",
    requireAuth,
    upload.fields([
      { name: "idFront", maxCount: 1 },
      { name: "idBack", maxCount: 1 },
      { name: "selfie", maxCount: 1 },
    ]),
    asyncHandler(async (req, res) => {
      const files = req.files as
        | { [field: string]: Express.Multer.File[] }
        | undefined;
      const verification = await submitVerification(
        (req as AuthedRequest).user,
        consentedValue(req.body?.consented),
        {
          idFront: requiredFile(files, "idFront"),
          idBack: requiredFile(files, "idBack"),
          selfie: requiredFile(files, "selfie"),
        },
        env,
        storage,
      );
      res.status(201).json({ verification });
    }),
  );

  router.get(
    "/admin/verifications",
    requireAuth,
    requireAdmin,
    asyncHandler(async (_req, res) => {
      res.json({ verifications: await listAdminVerifications() });
    }),
  );

  router.get(
    "/admin/verifications/:id",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      res.json({ verification: await getAdminVerification(String(req.params.id)) });
    }),
  );

  router.get(
    "/admin/verifications/:id/files/:type",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const fileType = verificationFileTypeSchema.safeParse(req.params.type);
      if (!fileType.success) {
        throw new HttpError(400, "VALIDATION_ERROR");
      }
      const file = await streamAdminVerificationFile(
        (req as AuthedRequest).user,
        String(req.params.id),
        fileType.data,
        env,
        storage,
      );
      res.setHeader("Content-Type", file.mime);
      res.setHeader("Cache-Control", "no-store, private");
      res.setHeader("Pragma", "no-cache");
      res.send(file.body);
    }),
  );

  router.post(
    "/admin/verifications/:id/approve",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      res.json({
        verification: await approveVerification(
          (req as AuthedRequest).user,
          String(req.params.id),
        ),
      });
    }),
  );

  router.post(
    "/admin/verifications/:id/reject",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const body = parseBody(verificationDecisionBodySchema, req.body);
      res.json({
        verification: await rejectVerification(
          (req as AuthedRequest).user,
          String(req.params.id),
          body.reason,
        ),
      });
    }),
  );

  router.post(
    "/admin/verifications/:id/revoke",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const body = parseBody(verificationDecisionBodySchema, req.body);
      res.json({
        verification: await revokeVerification(
          (req as AuthedRequest).user,
          String(req.params.id),
          body.reason,
        ),
      });
    }),
  );

  return router;
}
