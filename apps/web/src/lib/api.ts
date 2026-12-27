import {
  adminDisputeSchema,
  adminVerificationDetailSchema,
  adminVerificationSummarySchema,
  adminWithdrawalSchema,
  authSessionSchema,
  authUserSchema,
  chatMessageSchema,
  conversationSummarySchema,
  countrySchema,
  createTopupResponseSchema,
  dealSchema,
  orderSchema,
  orderSummarySchema,
  errorBodySchema,
  listRequestsResponseSchema,
  requestSummarySchema,
  topupSchema,
  verificationMeSchema,
  walletSchema,
  withdrawalSchema,
  type AdminDispute,
  type AdminVerificationDetail,
  type AdminVerificationSummary,
  type AdminWithdrawal,
  type AuthSession,
  type AuthUser,
  type ChatMessage,
  type ConversationSummary,
  type Country,
  type CreateDealBody,
  type CreateRequestBody,
  type CreateWithdrawalBody,
  type Deal,
  type DisputeReason,
  type Order,
  type OrderSummary,
  type CreateTopupResponse,
  type GoogleBody,
  type Locale,
  type LoginBody,
  type RegisterBody,
  type ListRequestsResponse,
  type RequestSummary,
  type ResolveOrderBody,
  type Topup,
  type VerificationFileType,
  type VerificationMe,
  type Wallet,
  type Withdrawal,
} from "@bringit/shared";

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

async function parseError(response: Response): Promise<ApiError> {
  try {
    const body: unknown = await response.json();
    const parsed = errorBodySchema.safeParse(body);
    if (parsed.success) {
      return new ApiError(response.status, parsed.data.error.code);
    }
  } catch {
    // Fall through to a generic code.
  }
  return new ApiError(response.status, "UNKNOWN");
}

async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (
    init.body &&
    !(init.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }
  if (accessToken && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }
  return fetch(path, {
    ...init,
    headers,
    credentials: "include",
  });
}

async function readSession(response: Response): Promise<AuthSession> {
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  const session = authSessionSchema.parse(body);
  setAccessToken(session.accessToken);
  return session;
}

export async function registerRequest(body: RegisterBody): Promise<AuthSession> {
  return readSession(
    await apiFetch("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );
}

export async function loginRequest(body: LoginBody): Promise<AuthSession> {
  return readSession(
    await apiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );
}

export async function googleRequest(body: GoogleBody): Promise<AuthSession> {
  return readSession(
    await apiFetch("/api/auth/google", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );
}

let refreshInFlight: Promise<AuthSession> | null = null;

export async function refreshRequest(): Promise<AuthSession> {
  if (!refreshInFlight) {
    refreshInFlight = (async () =>
      readSession(
        await apiFetch("/api/auth/refresh", {
          method: "POST",
        }),
      ))().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

export async function logoutRequest(): Promise<void> {
  const response = await apiFetch("/api/auth/logout", { method: "POST" });
  setAccessToken(null);
  if (!response.ok && response.status !== 204) {
    throw await parseError(response);
  }
}

export async function meRequest(): Promise<AuthUser> {
  const response = await apiFetch("/api/auth/me");
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return authUserSchema.parse((body as { user: unknown }).user);
}

export async function updateLocaleRequest(preferredLocale: Locale): Promise<AuthUser> {
  const response = await apiFetch("/api/auth/me", {
    method: "PATCH",
    body: JSON.stringify({ preferredLocale }),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return authUserSchema.parse((body as { user: unknown }).user);
}

export async function linkGoogleRequest(body: GoogleBody): Promise<AuthUser> {
  const response = await apiFetch("/api/auth/google/link", {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const parsed: unknown = await response.json();
  return authUserSchema.parse((parsed as { user: unknown }).user);
}

export async function getMyVerification(): Promise<VerificationMe> {
  const response = await apiFetch("/api/verifications/me");
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return verificationMeSchema.parse((body as { verification: unknown }).verification);
}

export async function submitVerification(input: {
  consented: boolean;
  idFront: File;
  idBack: File;
  selfie: File;
}): Promise<VerificationMe> {
  const form = new FormData();
  form.set("consented", input.consented ? "true" : "false");
  form.set("idFront", input.idFront);
  form.set("idBack", input.idBack);
  form.set("selfie", input.selfie);
  const response = await apiFetch("/api/verifications/me", {
    method: "POST",
    body: form,
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return verificationMeSchema.parse((body as { verification: unknown }).verification);
}

export async function listAdminVerifications(): Promise<AdminVerificationSummary[]> {
  const response = await apiFetch("/api/admin/verifications");
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return adminVerificationSummarySchema
    .array()
    .parse((body as { verifications: unknown }).verifications);
}

export async function getAdminVerification(
  id: string,
): Promise<AdminVerificationDetail> {
  const response = await apiFetch(`/api/admin/verifications/${id}`);
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return adminVerificationDetailSchema.parse(
    (body as { verification: unknown }).verification,
  );
}

export async function fetchAdminVerificationFile(
  id: string,
  fileType: VerificationFileType,
): Promise<Blob> {
  const response = await apiFetch(
    `/api/admin/verifications/${id}/files/${fileType}`,
  );
  if (!response.ok) {
    throw await parseError(response);
  }
  return response.blob();
}

export async function approveVerification(
  id: string,
): Promise<AdminVerificationDetail> {
  const response = await apiFetch(`/api/admin/verifications/${id}/approve`, {
    method: "POST",
    body: JSON.stringify({}),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return adminVerificationDetailSchema.parse(
    (body as { verification: unknown }).verification,
  );
}

export async function rejectVerification(
  id: string,
  reason: string,
): Promise<AdminVerificationDetail> {
  const response = await apiFetch(`/api/admin/verifications/${id}/reject`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return adminVerificationDetailSchema.parse(
    (body as { verification: unknown }).verification,
  );
}

export async function revokeVerification(
  id: string,
  reason: string,
): Promise<AdminVerificationDetail> {
  const response = await apiFetch(`/api/admin/verifications/${id}/revoke`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return adminVerificationDetailSchema.parse(
    (body as { verification: unknown }).verification,
  );
}

export async function listCountries(): Promise<Country[]> {
  const response = await apiFetch("/api/countries");
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return countrySchema.array().parse((body as { countries: unknown }).countries);
}

export async function listRequests(input: {
  countryCode?: string;
  page?: number;
  pageSize?: number;
} = {}): Promise<ListRequestsResponse> {
  const params = new URLSearchParams();
  if (input.countryCode) {
    params.set("countryCode", input.countryCode);
  }
  if (input.page) {
    params.set("page", String(input.page));
  }
  if (input.pageSize) {
    params.set("pageSize", String(input.pageSize));
  }
  const query = params.size > 0 ? `?${params.toString()}` : "";
  const response = await apiFetch(`/api/requests${query}`);
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return listRequestsResponseSchema.parse(body);
}

export async function getRequest(id: string): Promise<RequestSummary> {
  const response = await apiFetch(`/api/requests/${id}`);
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return requestSummarySchema.parse((body as { request: unknown }).request);
}

export async function createRequest(
  input: CreateRequestBody,
): Promise<RequestSummary> {
  const response = await apiFetch("/api/requests", {
    method: "POST",
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return requestSummarySchema.parse((body as { request: unknown }).request);
}

export async function closeRequest(id: string): Promise<RequestSummary> {
  const response = await apiFetch(`/api/requests/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ close: true }),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return requestSummarySchema.parse((body as { request: unknown }).request);
}

export async function startConversation(
  requestId: string,
): Promise<ConversationSummary> {
  const response = await apiFetch(`/api/requests/${requestId}/conversations`, {
    method: "POST",
    body: JSON.stringify({}),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return conversationSummarySchema.parse(
    (body as { conversation: unknown }).conversation,
  );
}

export async function listConversations(): Promise<ConversationSummary[]> {
  const response = await apiFetch("/api/conversations");
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return conversationSummarySchema
    .array()
    .parse((body as { conversations: unknown }).conversations);
}

export async function getConversation(id: string): Promise<ConversationSummary> {
  const response = await apiFetch(`/api/conversations/${id}`);
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return conversationSummarySchema.parse(
    (body as { conversation: unknown }).conversation,
  );
}

export async function listMessages(conversationId: string): Promise<ChatMessage[]> {
  const response = await apiFetch(`/api/conversations/${conversationId}/messages`);
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return chatMessageSchema
    .array()
    .parse((body as { messages: unknown }).messages);
}

export async function sendMessage(
  conversationId: string,
  body: string,
): Promise<ChatMessage> {
  const response = await apiFetch(`/api/conversations/${conversationId}/messages`, {
    method: "POST",
    body: JSON.stringify({ body }),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const parsed: unknown = await response.json();
  return chatMessageSchema.parse((parsed as { message: unknown }).message);
}

export async function getWallet(): Promise<Wallet> {
  const response = await apiFetch("/api/wallet");
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return walletSchema.parse((body as { wallet: unknown }).wallet);
}

export async function createTopup(
  amountMinor: number,
): Promise<CreateTopupResponse> {
  const response = await apiFetch("/api/wallet/topups", {
    method: "POST",
    body: JSON.stringify({ amountMinor }),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return createTopupResponseSchema.parse(body);
}

export async function getTopup(id: string): Promise<Topup> {
  const response = await apiFetch(`/api/wallet/topups/${id}`);
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return topupSchema.parse((body as { topup: unknown }).topup);
}

export async function listDeals(conversationId: string): Promise<Deal[]> {
  const response = await apiFetch(`/api/conversations/${conversationId}/deals`);
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return dealSchema.array().parse((body as { deals: unknown }).deals);
}

export async function proposeDeal(
  conversationId: string,
  input: CreateDealBody,
): Promise<Deal> {
  const response = await apiFetch(`/api/conversations/${conversationId}/deals`, {
    method: "POST",
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return dealSchema.parse((body as { deal: unknown }).deal);
}

export async function acceptDeal(dealId: string): Promise<Order> {
  const response = await apiFetch(`/api/deals/${dealId}/accept`, {
    method: "POST",
    body: JSON.stringify({}),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return orderSchema.parse((body as { order: unknown }).order);
}

export async function declineDeal(dealId: string): Promise<Deal> {
  const response = await apiFetch(`/api/deals/${dealId}/decline`, {
    method: "POST",
    body: JSON.stringify({}),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return dealSchema.parse((body as { deal: unknown }).deal);
}

export async function withdrawDeal(dealId: string): Promise<Deal> {
  const response = await apiFetch(`/api/deals/${dealId}/withdraw`, {
    method: "POST",
    body: JSON.stringify({}),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return dealSchema.parse((body as { deal: unknown }).deal);
}

export async function listOrders(): Promise<OrderSummary[]> {
  const response = await apiFetch("/api/orders");
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return orderSummarySchema.array().parse((body as { orders: unknown }).orders);
}

export async function getOrder(id: string): Promise<Order> {
  const response = await apiFetch(`/api/orders/${id}`);
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return orderSchema.parse((body as { order: unknown }).order);
}

export async function purchaseOrder(id: string, receipt: File): Promise<Order> {
  const form = new FormData();
  form.set("receipt", receipt);
  const response = await apiFetch(`/api/orders/${id}/purchase`, {
    method: "POST",
    body: form,
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return orderSchema.parse((body as { order: unknown }).order);
}

export async function shipOrder(id: string): Promise<Order> {
  const response = await apiFetch(`/api/orders/${id}/ship`, {
    method: "POST",
    body: JSON.stringify({}),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return orderSchema.parse((body as { order: unknown }).order);
}

export async function releaseOrder(id: string, code: string): Promise<Order> {
  const response = await apiFetch(`/api/orders/${id}/release`, {
    method: "POST",
    body: JSON.stringify({ code }),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return orderSchema.parse((body as { order: unknown }).order);
}

export async function cancelOrder(id: string): Promise<Order> {
  const response = await apiFetch(`/api/orders/${id}/cancel`, {
    method: "POST",
    body: JSON.stringify({}),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return orderSchema.parse((body as { order: unknown }).order);
}

export async function disputeOrder(
  id: string,
  reason: DisputeReason,
): Promise<Order> {
  const response = await apiFetch(`/api/orders/${id}/dispute`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return orderSchema.parse((body as { order: unknown }).order);
}

export async function fetchOrderReceipt(id: string): Promise<Blob> {
  const response = await apiFetch(`/api/orders/${id}/receipt/file`);
  if (!response.ok) {
    throw await parseError(response);
  }
  return response.blob();
}

export async function listWithdrawals(): Promise<Withdrawal[]> {
  const response = await apiFetch("/api/withdrawals");
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return withdrawalSchema
    .array()
    .parse((body as { withdrawals: unknown }).withdrawals);
}

export async function createWithdrawal(
  input: CreateWithdrawalBody,
): Promise<Withdrawal> {
  const response = await apiFetch("/api/withdrawals", {
    method: "POST",
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return withdrawalSchema.parse((body as { withdrawal: unknown }).withdrawal);
}

export async function listAdminDisputes(): Promise<AdminDispute[]> {
  const response = await apiFetch("/api/admin/disputes");
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return adminDisputeSchema
    .array()
    .parse((body as { disputes: unknown }).disputes);
}

export async function resolveAdminDispute(
  id: string,
  input: ResolveOrderBody,
): Promise<Order> {
  const response = await apiFetch(`/api/admin/disputes/${id}/resolve`, {
    method: "POST",
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return orderSchema.parse((body as { order: unknown }).order);
}

export async function listAdminWithdrawals(): Promise<AdminWithdrawal[]> {
  const response = await apiFetch("/api/admin/withdrawals");
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return adminWithdrawalSchema
    .array()
    .parse((body as { withdrawals: unknown }).withdrawals);
}

export async function markAdminWithdrawalPaid(id: string): Promise<Withdrawal> {
  const response = await apiFetch(`/api/admin/withdrawals/${id}/paid`, {
    method: "POST",
    body: JSON.stringify({}),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return withdrawalSchema.parse((body as { withdrawal: unknown }).withdrawal);
}

export async function rejectAdminWithdrawal(id: string): Promise<Withdrawal> {
  const response = await apiFetch(`/api/admin/withdrawals/${id}/reject`, {
    method: "POST",
    body: JSON.stringify({}),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  const body: unknown = await response.json();
  return withdrawalSchema.parse((body as { withdrawal: unknown }).withdrawal);
}
