import { Router } from "express";
import {
  createMessageBodySchema,
  listMessagesQuerySchema,
  type ApiEnv,
} from "@bringit/shared";
import { asyncHandler } from "../../http/async-handler.js";
import { parseUuid } from "../../http/ids.js";
import { createRateLimiter } from "../../http/rate-limit.js";
import { parseBody, parseQuery } from "../../http/validate.js";
import {
  createRequireAuth,
  type AuthedRequest,
} from "../auth/auth.middleware.js";
import { requireVerified } from "../verification/verification.middleware.js";
import {
  getConversation,
  getMessages,
  listMyConversations,
  postMessage,
  startConversation,
} from "./chat.service.js";

export function createChatRouter(env: ApiEnv): Router {
  const router = Router();
  const requireAuth = createRequireAuth(env);
  const messageLimiter = createRateLimiter({ windowMs: 60_000, max: 30 });

  router.post(
    "/requests/:id/conversations",
    requireAuth,
    requireVerified,
    asyncHandler(async (req, res) => {
      const conversation = await startConversation(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
      );
      res.status(201).json({ conversation });
    }),
  );

  router.get(
    "/conversations",
    requireAuth,
    asyncHandler(async (req, res) => {
      res.json({
        conversations: await listMyConversations((req as AuthedRequest).user),
      });
    }),
  );

  router.get(
    "/conversations/:id",
    requireAuth,
    asyncHandler(async (req, res) => {
      const conversation = await getConversation(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
      );
      res.json({ conversation });
    }),
  );

  router.get(
    "/conversations/:id/messages",
    requireAuth,
    asyncHandler(async (req, res) => {
      const query = parseQuery(listMessagesQuerySchema, {
        after: typeof req.query.after === "string" ? req.query.after : undefined,
      });
      const messages = await getMessages(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
        query.after,
      );
      res.json({ messages });
    }),
  );

  router.post(
    "/conversations/:id/messages",
    requireAuth,
    requireVerified,
    messageLimiter,
    asyncHandler(async (req, res) => {
      const body = parseBody(createMessageBodySchema, req.body);
      const message = await postMessage(
        (req as AuthedRequest).user,
        parseUuid(String(req.params.id)),
        body,
      );
      res.status(201).json({ message });
    }),
  );

  return router;
}
