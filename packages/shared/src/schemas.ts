import { z } from "zod";

export const localeSchema = z.enum(["en", "ar"]);
export type Locale = z.infer<typeof localeSchema>;

export const healthResponseSchema = z.object({
  status: z.enum(["ok", "error"]),
  db: z.enum(["up", "down"]),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;

export const apiEnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(4000),
    DATABASE_URL: z.string().min(1),
    JWT_ACCESS_SECRET: z.string().min(32),
    GOOGLE_CLIENT_ID: z.string().min(1),
    WEB_ORIGIN: z.string().url().default("http://localhost:5173"),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    REFRESH_TOKEN_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(60 * 60 * 24 * 14),
    FILE_ENCRYPTION_KEY: z
      .string()
      .regex(/^[0-9a-fA-F]{64}$/, "FILE_ENCRYPTION_KEY must be 32-byte hex"),
    STORAGE_PROVIDER: z.enum(["local", "cloudinary"]).optional(),
    LOCAL_STORAGE_DIR: z.string().min(1).optional(),
    CLOUDINARY_URL: z.string().min(1).optional(),
    CLOUDINARY_CLOUD_NAME: z.string().min(1).optional(),
    CLOUDINARY_API_KEY: z.string().min(1).optional(),
    CLOUDINARY_API_SECRET: z.string().min(1).optional(),
    PAYMENT_PROVIDER: z.enum(["fake", "paymob"]).optional(),
    PAYMOB_BASE_URL: z.string().url().default("https://accept.paymob.com"),
    PAYMOB_SECRET_KEY: z.string().min(1).optional(),
    PAYMOB_PUBLIC_KEY: z.string().min(1).optional(),
    PAYMOB_HMAC_SECRET: z.string().min(1).optional(),
    PAYMOB_INTEGRATION_ID: z.coerce.number().int().positive().optional(),
    PAYMOB_INTEGRATION_ID_CARD: z.coerce.number().int().positive().optional(),
    PAYMOB_INTEGRATION_ID_WALLET: z.coerce.number().int().positive().optional(),
    API_PUBLIC_URL: z.string().url().optional(),
  })
  .superRefine((env, ctx) => {
    const provider =
      env.STORAGE_PROVIDER ?? (env.NODE_ENV === "production" ? "cloudinary" : "local");
    if (provider === "cloudinary") {
      const hasUrl = Boolean(env.CLOUDINARY_URL);
      const hasParts = Boolean(
        env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET,
      );
      if (!hasUrl && !hasParts) {
        ctx.addIssue({
          code: "custom",
          message: "Cloudinary credentials are required when STORAGE_PROVIDER=cloudinary",
          path: ["CLOUDINARY_URL"],
        });
      }
    }

    const paymentProvider =
      env.PAYMENT_PROVIDER ?? (env.NODE_ENV === "test" ? "fake" : "paymob");
    if (!env.PAYMOB_HMAC_SECRET) {
      ctx.addIssue({
        code: "custom",
        message: "PAYMOB_HMAC_SECRET is required",
        path: ["PAYMOB_HMAC_SECRET"],
      });
    }
    if (paymentProvider !== "paymob") {
      return;
    }
    if (!env.PAYMOB_SECRET_KEY) {
      ctx.addIssue({
        code: "custom",
        message: "PAYMOB_SECRET_KEY is required when PAYMENT_PROVIDER=paymob",
        path: ["PAYMOB_SECRET_KEY"],
      });
    }
    if (!env.PAYMOB_PUBLIC_KEY) {
      ctx.addIssue({
        code: "custom",
        message: "PAYMOB_PUBLIC_KEY is required when PAYMENT_PROVIDER=paymob",
        path: ["PAYMOB_PUBLIC_KEY"],
      });
    }
    if (!env.PAYMOB_INTEGRATION_ID && !env.PAYMOB_INTEGRATION_ID_CARD) {
      ctx.addIssue({
        code: "custom",
        message: "A Paymob integration ID is required when PAYMENT_PROVIDER=paymob",
        path: ["PAYMOB_INTEGRATION_ID"],
      });
    }
  });
export type ApiEnv = z.infer<typeof apiEnvSchema>;

export const webEnvSchema = z.object({
  VITE_API_URL: z.string().url().optional(),
  VITE_SOCKET_URL: z.string().url().optional(),
  VITE_GOOGLE_CLIENT_ID: z.string().min(1).optional(),
});
export type WebEnv = z.infer<typeof webEnvSchema>;

export const errorBodySchema = z.object({
  error: z.object({
    code: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ErrorBody = z.infer<typeof errorBodySchema>;

export const authUserSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  email: z.string().email(),
  preferredLocale: localeSchema,
  isAdmin: z.boolean(),
});
export type AuthUser = z.infer<typeof authUserSchema>;

export const authSessionSchema = z.object({
  accessToken: z.string().min(1),
  user: authUserSchema,
});
export type AuthSession = z.infer<typeof authSessionSchema>;

export const registerBodySchema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
  preferredLocale: localeSchema.optional(),
});
export type RegisterBody = z.infer<typeof registerBodySchema>;

export const loginBodySchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});
export type LoginBody = z.infer<typeof loginBodySchema>;

export const googleBodySchema = z.object({
  idToken: z.string().min(1),
  preferredLocale: localeSchema.optional(),
});
export type GoogleBody = z.infer<typeof googleBodySchema>;

export const updateMeBodySchema = z.object({
  preferredLocale: localeSchema,
});
export type UpdateMeBody = z.infer<typeof updateMeBodySchema>;

export const verificationStatusSchema = z.enum([
  "NONE",
  "PENDING",
  "APPROVED",
  "REJECTED",
  "REVOKED",
]);
export type VerificationStatus = z.infer<typeof verificationStatusSchema>;

export const verificationFileTypeSchema = z.enum(["id_front", "id_back", "selfie"]);
export type VerificationFileType = z.infer<typeof verificationFileTypeSchema>;

export const verificationMeSchema = z.object({
  verified: z.boolean(),
  status: verificationStatusSchema,
  rejectionReason: z.string().nullable(),
  createdAt: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  filesDeletedAt: z.string().nullable(),
});
export type VerificationMe = z.infer<typeof verificationMeSchema>;

export const verificationDecisionBodySchema = z.object({
  reason: z.string().trim().min(1).max(500),
});
export type VerificationDecisionBody = z.infer<typeof verificationDecisionBodySchema>;

export const adminVerificationSummarySchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  userName: z.string(),
  userEmail: z.string().email(),
  status: z.enum(["PENDING", "APPROVED", "REJECTED", "REVOKED"]),
  rejectionReason: z.string().nullable(),
  createdAt: z.string(),
  reviewedAt: z.string().nullable(),
  filesDeletedAt: z.string().nullable(),
});
export type AdminVerificationSummary = z.infer<typeof adminVerificationSummarySchema>;

export const verificationFileViewSchema = z.object({
  id: z.string().uuid(),
  adminId: z.string().uuid(),
  fileType: verificationFileTypeSchema,
  viewedAt: z.string(),
});
export type VerificationFileView = z.infer<typeof verificationFileViewSchema>;

export const adminVerificationDetailSchema = adminVerificationSummarySchema.extend({
  views: z.array(verificationFileViewSchema),
});
export type AdminVerificationDetail = z.infer<typeof adminVerificationDetailSchema>;

export const countryCodeSchema = z.string().regex(/^[A-Z]{2}$/);
export type CountryCode = z.infer<typeof countryCodeSchema>;

export const countrySchema = z.object({
  code: countryCodeSchema,
  nameEn: z.string().min(1),
  nameAr: z.string().min(1),
});
export type Country = z.infer<typeof countrySchema>;

export const createRequestBodySchema = z.object({
  productUrl: z
    .string()
    .trim()
    .url()
    .refine((value) => value.startsWith("http://") || value.startsWith("https://")),
  title: z.string().trim().min(1).max(120),
  countryCode: countryCodeSchema,
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  confirmedRules: z.boolean(),
});
export type CreateRequestBody = z.infer<typeof createRequestBodySchema>;

export const DEFAULT_REQUESTS_PAGE_SIZE = 12;
export const MAX_REQUESTS_PAGE_SIZE = 50;

export const listRequestsQuerySchema = z.object({
  countryCode: countryCodeSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_REQUESTS_PAGE_SIZE)
    .default(DEFAULT_REQUESTS_PAGE_SIZE),
});
export type ListRequestsQuery = z.infer<typeof listRequestsQuerySchema>;

export const patchRequestBodySchema = z.object({
  close: z.literal(true),
});
export type PatchRequestBody = z.infer<typeof patchRequestBodySchema>;

export const requestSummarySchema = z.object({
  id: z.string().uuid(),
  customerId: z.string().uuid(),
  productUrl: z.string(),
  title: z.string(),
  countryCode: z.string(),
  deadline: z.string(),
  createdAt: z.string(),
  closedAt: z.string().nullable(),
});
export type RequestSummary = z.infer<typeof requestSummarySchema>;

export const listRequestsResponseSchema = z.object({
  requests: requestSummarySchema.array(),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
  totalPages: z.number().int().min(0),
});
export type ListRequestsResponse = z.infer<typeof listRequestsResponseSchema>;

export const MIN_TOPUP_MINOR = 50 * 100;
export const MAX_TOPUP_MINOR = 50_000 * 100;

export const conversationSummarySchema = z.object({
  id: z.string().uuid(),
  requestId: z.string().uuid(),
  requestTitle: z.string(),
  customerId: z.string().uuid(),
  travellerId: z.string().uuid(),
  createdAt: z.string(),
});
export type ConversationSummary = z.infer<typeof conversationSummarySchema>;

export const chatMessageSchema = z.object({
  id: z.string().uuid(),
  conversationId: z.string().uuid(),
  senderId: z.string().uuid(),
  body: z.string(),
  createdAt: z.string(),
});
export type ChatMessage = z.infer<typeof chatMessageSchema>;

export const createMessageBodySchema = z.object({
  body: z.string().trim().min(1).max(2000),
});
export type CreateMessageBody = z.infer<typeof createMessageBodySchema>;

export const listMessagesQuerySchema = z.object({
  after: z.string().min(1).optional(),
});
export type ListMessagesQuery = z.infer<typeof listMessagesQuerySchema>;

export const createTopupBodySchema = z.object({
  amountMinor: z.number().int().min(MIN_TOPUP_MINOR).max(MAX_TOPUP_MINOR),
});
export type CreateTopupBody = z.infer<typeof createTopupBodySchema>;

export const topupStatusSchema = z.enum(["PENDING", "PAID", "FAILED"]);
export type TopupStatus = z.infer<typeof topupStatusSchema>;

export const topupSchema = z.object({
  id: z.string().uuid(),
  amountMinor: z.number().int().positive(),
  status: topupStatusSchema,
  createdAt: z.string(),
});
export type Topup = z.infer<typeof topupSchema>;

export const createTopupResponseSchema = z.object({
  topup: topupSchema,
  checkoutUrl: z.string().url(),
});
export type CreateTopupResponse = z.infer<typeof createTopupResponseSchema>;

export const walletHistoryItemSchema = z.object({
  id: z.string().uuid(),
  type: z.enum([
    "TOPUP",
    "HOLD",
    "RELEASE",
    "REFUND",
    "WITHDRAWAL_REQUEST",
    "WITHDRAWAL_PAID",
    "WITHDRAWAL_REJECTED",
  ]),
  direction: z.enum(["DEBIT", "CREDIT"]),
  amountMinor: z.number().int().positive(),
  createdAt: z.string(),
});
export type WalletHistoryItem = z.infer<typeof walletHistoryItemSchema>;

export const walletSchema = z.object({
  availableMinor: z.number().int(),
  heldMinor: z.number().int().nonnegative(),
  history: z.array(walletHistoryItemSchema),
});
export type Wallet = z.infer<typeof walletSchema>;

export const calendarDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const dealStatusSchema = z.enum([
  "PENDING",
  "ACCEPTED",
  "DECLINED",
  "WITHDRAWN",
]);
export type DealStatus = z.infer<typeof dealStatusSchema>;

export const createDealBodySchema = z.object({
  itemPriceMinor: z.number().int().positive(),
  feeMinor: z.number().int().nonnegative(),
  deliveryDate: calendarDateSchema,
});
export type CreateDealBody = z.infer<typeof createDealBodySchema>;

export const dealSchema = z.object({
  id: z.string().uuid(),
  conversationId: z.string().uuid(),
  itemPriceMinor: z.number().int().positive(),
  feeMinor: z.number().int().nonnegative(),
  deliveryDate: calendarDateSchema,
  status: dealStatusSchema,
  createdAt: z.string(),
  orderId: z.string().uuid().nullable(),
});
export type Deal = z.infer<typeof dealSchema>;

export const orderStatusSchema = z.enum([
  "FUNDED",
  "PURCHASED",
  "IN_TRANSIT",
  "DISPUTED",
  "COMPLETED",
  "REFUNDED",
]);
export type OrderStatus = z.infer<typeof orderStatusSchema>;

export const orderEventSchema = z.object({
  id: z.string().uuid(),
  actorId: z.string().uuid().nullable(),
  fromStatus: orderStatusSchema.nullable(),
  toStatus: orderStatusSchema,
  createdAt: z.string(),
});
export type OrderEvent = z.infer<typeof orderEventSchema>;

export const orderSchema = z.object({
  id: z.string().uuid(),
  dealId: z.string().uuid(),
  requestId: z.string().uuid(),
  requestTitle: z.string(),
  conversationId: z.string().uuid(),
  customerId: z.string().uuid(),
  travellerId: z.string().uuid(),
  status: orderStatusSchema,
  itemPriceMinor: z.number().int().positive(),
  feeMinor: z.number().int().nonnegative(),
  totalMinor: z.number().int().positive(),
  deliveryDate: calendarDateSchema,
  receiptAvailable: z.boolean(),
  deliveryCode: z.string().regex(/^\d{6}$/).nullable(),
  codeAttempts: z.number().int().nonnegative(),
  codeLocked: z.boolean(),
  createdAt: z.string(),
  events: z.array(orderEventSchema),
});
export type Order = z.infer<typeof orderSchema>;

export const orderSummarySchema = orderSchema.omit({ events: true });
export type OrderSummary = z.infer<typeof orderSummarySchema>;

export const releaseOrderBodySchema = z.object({
  code: z.string().regex(/^\d{6}$/),
});
export type ReleaseOrderBody = z.infer<typeof releaseOrderBodySchema>;

export const DISPUTE_REASONS = [
  "NEVER_DELIVERED",
  "WRONG_OR_DAMAGED",
  "CODE_WITHHELD",
] as const;
export const disputeReasonSchema = z.enum(DISPUTE_REASONS);
export type DisputeReason = z.infer<typeof disputeReasonSchema>;

export const disputeOrderBodySchema = z.object({
  reason: disputeReasonSchema,
});
export type DisputeOrderBody = z.infer<typeof disputeOrderBodySchema>;

export const resolveOrderBodySchema = z.object({
  outcome: z.enum(["COMPLETED", "REFUNDED"]),
  resolution: z.string().trim().min(1).max(500),
});
export type ResolveOrderBody = z.infer<typeof resolveOrderBodySchema>;

export const adminDisputeSchema = z.object({
  id: z.string().uuid(),
  orderId: z.string().uuid(),
  openedBy: z.string().uuid(),
  reason: disputeReasonSchema,
  resolution: z.string().nullable(),
  resolvedBy: z.string().uuid().nullable(),
  createdAt: z.string(),
  resolvedAt: z.string().nullable(),
  orderStatus: orderStatusSchema,
  requestTitle: z.string(),
  conversationId: z.string().uuid(),
  customerId: z.string().uuid(),
  travellerId: z.string().uuid(),
  totalMinor: z.number().int().positive(),
});
export type AdminDispute = z.infer<typeof adminDisputeSchema>;

export const withdrawalMethodSchema = z.enum([
  "INSTAPAY",
  "MOBILE_WALLET",
  "BANK",
]);
export type WithdrawalMethod = z.infer<typeof withdrawalMethodSchema>;

export const withdrawalStatusSchema = z.enum(["PENDING", "PAID", "REJECTED"]);
export type WithdrawalStatus = z.infer<typeof withdrawalStatusSchema>;

export const FAKE_WITHDRAWAL_DESTINATIONS = {
  INSTAPAY: "demo.instapay@bringit",
  MOBILE_WALLET: "01000000000",
  BANK: "EG00BRINGITDEMO000000000000",
} as const;

export const createWithdrawalBodySchema = z.object({
  method: withdrawalMethodSchema,
  destination: z.string().trim().min(1).max(120),
  amountMinor: z.number().int().positive(),
});
export type CreateWithdrawalBody = z.infer<typeof createWithdrawalBodySchema>;

export const withdrawalSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  method: withdrawalMethodSchema,
  destination: z.string(),
  amountMinor: z.number().int().positive(),
  status: withdrawalStatusSchema,
  createdAt: z.string(),
  processedAt: z.string().nullable(),
});
export type Withdrawal = z.infer<typeof withdrawalSchema>;

export const adminWithdrawalSchema = withdrawalSchema.extend({
  userName: z.string(),
  userEmail: z.string().email(),
});
export type AdminWithdrawal = z.infer<typeof adminWithdrawalSchema>;

export const receiptUrlSchema = z.object({
  url: z.string().min(1),
});
export type ReceiptUrl = z.infer<typeof receiptUrlSchema>;
