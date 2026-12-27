import { Router } from "express";
import { createDealBodySchema, type ApiEnv } from "@bringit/shared";
import { asyncHandler } from "../../http/async-handler.js";
import { parseUuid } from "../../http/ids.js";
import { parseBody } from "../../http/validate.js";
import {
  createRequireAuth,
  type AuthedRequest,
} from "../auth/auth.middleware.js";
import { requireVerified } from "../verification/verification.middleware.js";
import {
  acceptDeal,
  declineDeal,
  listDeals,
  proposeDeal,
  withdrawDeal,
} from "./deals.service.js";

export function createDealsRouter(env: ApiEnv): Router {
  const router = Router();
  const requireAuth = createRequireAuth(env);

  router.get(
    "/conversations/:id/deals",
    requireAuth,
    asyncHandler(async (req, res) => {
      const deals = await listDeals(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
      );
      res.json({ deals });
    }),
  );

  router.post(
    "/conversations/:id/deals",
    requireAuth,
    requireVerified,
    asyncHandler(async (req, res) => {
      const body = parseBody(createDealBodySchema, req.body);
      const deal = await proposeDeal(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
        body,
      );
      res.status(201).json({ deal });
    }),
  );

  router.post(
    "/deals/:id/accept",
    requireAuth,
    requireVerified,
    asyncHandler(async (req, res) => {
      const order = await acceptDeal(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
        env,
      );
      res.status(201).json({ order });
    }),
  );

  router.post(
    "/deals/:id/decline",
    requireAuth,
    asyncHandler(async (req, res) => {
      const deal = await declineDeal(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
      );
      res.json({ deal });
    }),
  );

  router.post(
    "/deals/:id/withdraw",
    requireAuth,
    asyncHandler(async (req, res) => {
      const deal = await withdrawDeal(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
      );
      res.json({ deal });
    }),
  );

  return router;
}
