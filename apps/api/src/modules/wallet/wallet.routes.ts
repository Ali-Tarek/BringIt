import { Router } from "express";
import {
  createTopupBodySchema,
  createWithdrawalBodySchema,
  type ApiEnv,
} from "@bringit/shared";
import { asyncHandler } from "../../http/async-handler.js";
import { HttpError } from "../../http/errors.js";
import { parseUuid } from "../../http/ids.js";
import { parseBody } from "../../http/validate.js";
import {
  createRequireAuth,
  requireAdmin,
  type AuthedRequest,
} from "../auth/auth.middleware.js";
import type { PaymentProvider } from "../payments/provider.js";
import {
  applyPaymobWebhook,
  getTopup,
  getWallet,
  startTopup,
} from "./wallet.service.js";
import {
  listAdminWithdrawals,
  listMyWithdrawals,
  markWithdrawalPaid,
  rejectWithdrawal,
  requestWithdrawal,
} from "./withdrawals.service.js";

export function createWalletRouter(
  env: ApiEnv,
  provider: PaymentProvider,
): Router {
  const router = Router();
  const requireAuth = createRequireAuth(env);

  router.get(
    "/wallet",
    requireAuth,
    asyncHandler(async (req, res) => {
      res.json({ wallet: await getWallet((req as AuthedRequest).user) });
    }),
  );

  router.post(
    "/wallet/topups",
    requireAuth,
    asyncHandler(async (req, res) => {
      const body = parseBody(createTopupBodySchema, req.body);
      const created = await startTopup(
        (req as AuthedRequest).user,
        body,
        env,
        provider,
      );
      res.status(201).json(created);
    }),
  );

  router.get(
    "/wallet/topups/:id",
    requireAuth,
    asyncHandler(async (req, res) => {
      const topup = await getTopup(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
      );
      res.json({ topup });
    }),
  );

  router.get(
    "/withdrawals",
    requireAuth,
    asyncHandler(async (req, res) => {
      res.json({
        withdrawals: await listMyWithdrawals((req as AuthedRequest).user),
      });
    }),
  );

  router.post(
    "/withdrawals",
    requireAuth,
    asyncHandler(async (req, res) => {
      const body = parseBody(createWithdrawalBodySchema, req.body);
      const withdrawal = await requestWithdrawal(
        (req as AuthedRequest).user,
        body,
      );
      res.status(201).json({ withdrawal });
    }),
  );

  router.get(
    "/admin/withdrawals",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      res.json({
        withdrawals: await listAdminWithdrawals((req as AuthedRequest).user),
      });
    }),
  );

  router.post(
    "/admin/withdrawals/:id/paid",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const withdrawal = await markWithdrawalPaid(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
      );
      res.json({ withdrawal });
    }),
  );

  router.post(
    "/admin/withdrawals/:id/reject",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const withdrawal = await rejectWithdrawal(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
      );
      res.json({ withdrawal });
    }),
  );

  router.post(
    "/webhooks/paymob",
    asyncHandler(async (req, res) => {
      const hmac =
        typeof req.query.hmac === "string" ? req.query.hmac : "";
      if (!hmac) {
        throw new HttpError(401, "INVALID_HMAC");
      }
      await applyPaymobWebhook(req.body, hmac, env);
      res.status(200).json({ received: true });
    }),
  );

  return router;
}
