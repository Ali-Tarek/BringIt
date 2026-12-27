import cookieParser from "cookie-parser";
import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import multer from "multer";
import type { ApiEnv } from "@bringit/shared";
import { loadEnv } from "./env.js";
import { errorBody, HttpError } from "./http/errors.js";
import { createOriginCheck } from "./http/csrf.js";
import {
  createGoogleTokenVerifier,
  type GoogleTokenVerifier,
} from "./modules/auth/auth.google.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { healthRouter } from "./modules/health/health.routes.js";
import { createChatRouter } from "./modules/chat/chat.routes.js";
import { createDealsRouter } from "./modules/deals/deals.routes.js";
import { createOrdersRouter } from "./modules/orders/orders.routes.js";
import {
  createPaymentProvider,
  type PaymentProvider,
} from "./modules/payments/provider.js";
import { createRequestsRouter } from "./modules/requests/requests.routes.js";
import { createStorageRouter } from "./modules/storage/storage.routes.js";
import { createVerificationRouter } from "./modules/verification/verification.routes.js";
import { createWalletRouter } from "./modules/wallet/wallet.routes.js";
import { createStorageProvider, type StorageProvider } from "./storage/index.js";

export type CreateAppOptions = {
  env?: ApiEnv;
  verifyGoogleIdToken?: GoogleTokenVerifier;
  storage?: StorageProvider;
  paymentProvider?: PaymentProvider;
};

export function createApp(options: CreateAppOptions = {}): Express {
  const env = options.env ?? loadEnv();
  const verifyGoogleIdToken =
    options.verifyGoogleIdToken ?? createGoogleTokenVerifier(env.GOOGLE_CLIENT_ID);
  const storage = options.storage ?? createStorageProvider(env);
  const paymentProvider =
    options.paymentProvider ?? createPaymentProvider(env);

  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json());
  app.use(cookieParser());
  app.use(createOriginCheck([env.WEB_ORIGIN]));
  app.use(healthRouter);
  app.use(createAuthRouter(env, verifyGoogleIdToken));
  app.use(createRequestsRouter(env));
  app.use(createChatRouter(env));
  app.use(createDealsRouter(env));
  app.use(createOrdersRouter(env, storage));
  app.use(createWalletRouter(env, paymentProvider));
  app.use(createVerificationRouter(env, storage));
  app.use(createStorageRouter(env, storage));
  app.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    if (error instanceof multer.MulterError) {
      const code = error.code === "LIMIT_FILE_SIZE" ? "FILE_TOO_LARGE" : "VALIDATION_ERROR";
      res.status(400).json(errorBody(code));
      return;
    }
    if (error instanceof HttpError) {
      res.status(error.status).json(errorBody(error.code, error.details));
      return;
    }
    console.error(error);
    res.status(500).json(errorBody("INTERNAL_ERROR"));
  });
  return app;
}
