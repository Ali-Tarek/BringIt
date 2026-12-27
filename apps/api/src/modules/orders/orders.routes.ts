import { Router } from "express";
import multer from "multer";
import {
  disputeOrderBodySchema,
  releaseOrderBodySchema,
  resolveOrderBodySchema,
  type ApiEnv,
} from "@bringit/shared";
import { asyncHandler } from "../../http/async-handler.js";
import { HttpError } from "../../http/errors.js";
import { parseUuid } from "../../http/ids.js";
import { parseBody } from "../../http/validate.js";
import type { StorageProvider } from "../../storage/index.js";
import {
  createRequireAuth,
  requireAdmin,
  type AuthedRequest,
} from "../auth/auth.middleware.js";
import {
  cancelOrder,
  disputeOrder,
  getOrder,
  getReceiptUrl,
  listAdminDisputes,
  listMyOrders,
  purchaseOrder,
  releaseOrder,
  resolveDispute,
  resolveOrder,
  shipOrder,
  streamReceipt,
} from "./orders.service.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
});

export function createOrdersRouter(
  env: ApiEnv,
  storage: StorageProvider,
): Router {
  const router = Router();
  const requireAuth = createRequireAuth(env);

  router.get(
    "/orders",
    requireAuth,
    asyncHandler(async (req, res) => {
      res.json({
        orders: await listMyOrders((req as AuthedRequest).user, env),
      });
    }),
  );

  router.get(
    "/orders/:id",
    requireAuth,
    asyncHandler(async (req, res) => {
      const order = await getOrder(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
        env,
      );
      res.json({ order });
    }),
  );

  router.get(
    "/orders/:id/receipt",
    requireAuth,
    asyncHandler(async (req, res) => {
      const receipt = await getReceiptUrl(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
        storage,
      );
      res.json(receipt);
    }),
  );

  router.get(
    "/orders/:id/receipt/file",
    requireAuth,
    asyncHandler(async (req, res) => {
      const file = await streamReceipt(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
        storage,
      );
      res.setHeader("Content-Type", file.mime);
      res.setHeader("Cache-Control", "no-store, private");
      res.send(file.body);
    }),
  );

  router.post(
    "/orders/:id/purchase",
    requireAuth,
    upload.single("receipt"),
    asyncHandler(async (req, res) => {
      const file = req.file?.buffer;
      if (!file) {
        throw new HttpError(400, "RECEIPT_REQUIRED");
      }
      const order = await purchaseOrder(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
        file,
        env,
        storage,
      );
      res.json({ order });
    }),
  );

  router.post(
    "/orders/:id/ship",
    requireAuth,
    asyncHandler(async (req, res) => {
      const order = await shipOrder(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
        env,
      );
      res.json({ order });
    }),
  );

  router.post(
    "/orders/:id/release",
    requireAuth,
    asyncHandler(async (req, res) => {
      const body = parseBody(releaseOrderBodySchema, req.body);
      const order = await releaseOrder(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
        body,
        env,
      );
      res.json({ order });
    }),
  );

  router.post(
    "/orders/:id/cancel",
    requireAuth,
    asyncHandler(async (req, res) => {
      const order = await cancelOrder(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
        env,
      );
      res.json({ order });
    }),
  );

  router.post(
    "/orders/:id/dispute",
    requireAuth,
    asyncHandler(async (req, res) => {
      const body = parseBody(disputeOrderBodySchema, req.body);
      const order = await disputeOrder(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
        body,
        env,
      );
      res.json({ order });
    }),
  );

  router.post(
    "/admin/orders/:id/resolve",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const body = parseBody(resolveOrderBodySchema, req.body);
      const order = await resolveOrder(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
        body,
        env,
      );
      res.json({ order });
    }),
  );

  router.get(
    "/admin/disputes",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      res.json({
        disputes: await listAdminDisputes((req as AuthedRequest).user),
      });
    }),
  );

  router.post(
    "/admin/disputes/:id/resolve",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const body = parseBody(resolveOrderBodySchema, req.body);
      const order = await resolveDispute(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
        body,
        env,
      );
      res.json({ order });
    }),
  );

  return router;
}
