import { Router } from "express";
import {
  createRequestBodySchema,
  listRequestsQuerySchema,
  patchRequestBodySchema,
  type ApiEnv,
} from "@bringit/shared";
import { asyncHandler } from "../../http/async-handler.js";
import { HttpError } from "../../http/errors.js";
import { parseBody, parseQuery } from "../../http/validate.js";
import {
  createOptionalAuth,
  createRequireAuth,
  type AuthedRequest,
  type MaybeAuthedRequest,
} from "../auth/auth.middleware.js";
import { requireVerified } from "../verification/verification.middleware.js";
import {
  closeRequest,
  getRequest,
  listCountryOptions,
  listRequests,
  postRequest,
} from "./requests.service.js";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function requestId(value: string): string {
  if (!UUID_RE.test(value)) {
    throw new HttpError(400, "VALIDATION_ERROR");
  }
  return value;
}

export function createRequestsRouter(env: ApiEnv): Router {
  const router = Router();
  const requireAuth = createRequireAuth(env);
  const optionalAuth = createOptionalAuth(env);

  router.get(
    "/countries",
    asyncHandler(async (_req, res) => {
      res.json({ countries: await listCountryOptions() });
    }),
  );

  router.get(
    "/requests",
    asyncHandler(async (req, res) => {
      const query = parseQuery(listRequestsQuerySchema, {
        countryCode:
          typeof req.query.countryCode === "string"
            ? req.query.countryCode
            : undefined,
        page: typeof req.query.page === "string" ? req.query.page : undefined,
        pageSize:
          typeof req.query.pageSize === "string" ? req.query.pageSize : undefined,
      });
      res.json(await listRequests(query));
    }),
  );

  router.post(
    "/requests",
    requireAuth,
    requireVerified,
    asyncHandler(async (req, res) => {
      const body = parseBody(createRequestBodySchema, req.body);
      const request = await postRequest((req as AuthedRequest).user, body);
      res.status(201).json({ request });
    }),
  );

  router.get(
    "/requests/:id",
    optionalAuth,
    asyncHandler(async (req, res) => {
      const request = await getRequest(
        requestId(String(req.params.id)),
        (req as MaybeAuthedRequest).user,
      );
      res.json({ request });
    }),
  );

  router.patch(
    "/requests/:id",
    requireAuth,
    asyncHandler(async (req, res) => {
      parseBody(patchRequestBodySchema, req.body);
      const request = await closeRequest(
        (req as AuthedRequest).user,
        requestId(String(req.params.id)),
      );
      res.json({ request });
    }),
  );

  return router;
}
