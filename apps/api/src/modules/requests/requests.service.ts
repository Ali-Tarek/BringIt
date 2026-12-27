import {
  findProhibitedCategory,
  type Country,
  type CreateRequestBody,
  type ListRequestsQuery,
  type ListRequestsResponse,
  type RequestSummary,
} from "@bringit/shared";
import { HttpError } from "../../http/errors.js";
import type { UserRecord } from "../auth/auth.repository.js";
import {
  closeOpenRequest,
  countOpenRequests,
  createRequest,
  declinePendingDealsForRequest,
  findAcceptedDealForRequest,
  findCountry,
  findRequestById,
  listCountries,
  listOpenRequests,
  withTransaction,
  type CountryRecord,
  type RequestRecord,
} from "./requests.repository.js";

function asIso(value: Date | string): string {
  return (value instanceof Date ? value : new Date(value)).toISOString();
}

function asDateOnly(value: Date | string): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    return value.slice(0, 10);
  }
  return asIso(value).slice(0, 10);
}

function todayInCairo(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(
    new Date(),
  );
}

function isCalendarDate(value: string): boolean {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function toSummary(row: RequestRecord): RequestSummary {
  return {
    id: row.id,
    customerId: row.customer_id,
    productUrl: row.product_url,
    title: row.title,
    countryCode: row.country_code.trim(),
    deadline: asDateOnly(row.deadline),
    createdAt: asIso(row.created_at),
    closedAt: row.closed_at ? asIso(row.closed_at) : null,
  };
}

function toCountry(row: CountryRecord): Country {
  return {
    code: row.code.trim(),
    nameEn: row.name_en,
    nameAr: row.name_ar,
  };
}

export async function listRequests(
  query: ListRequestsQuery,
): Promise<ListRequestsResponse> {
  if (query.countryCode) {
    const country = await findCountry(query.countryCode);
    if (!country) {
      throw new HttpError(400, "UNKNOWN_COUNTRY");
    }
  }
  const total = await countOpenRequests(query.countryCode);
  const rows = await listOpenRequests(query.countryCode, {
    limit: query.pageSize,
    offset: (query.page - 1) * query.pageSize,
  });
  return {
    requests: rows.map(toSummary),
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
  };
}

export async function listCountryOptions(): Promise<Country[]> {
  return (await listCountries()).map(toCountry);
}

export async function getRequest(
  id: string,
  viewer: UserRecord | undefined,
): Promise<RequestSummary> {
  const row = await findRequestById(id);
  if (!row) {
    throw new HttpError(404, "NOT_FOUND");
  }
  if (row.closed_at) {
    const allowed =
      viewer && (viewer.is_admin || viewer.id === row.customer_id);
    if (!allowed) {
      throw new HttpError(404, "NOT_FOUND");
    }
  }
  return toSummary(row);
}

export async function postRequest(
  user: UserRecord,
  body: CreateRequestBody,
): Promise<RequestSummary> {
  if (!body.confirmedRules) {
    throw new HttpError(400, "RULES_CONFIRMATION_REQUIRED");
  }
  if (!isCalendarDate(body.deadline) || body.deadline <= todayInCairo()) {
    throw new HttpError(400, "DEADLINE_NOT_FUTURE");
  }
  if (findProhibitedCategory(body.title, body.productUrl)) {
    throw new HttpError(400, "PROHIBITED_ITEM");
  }
  const country = await findCountry(body.countryCode);
  if (!country) {
    throw new HttpError(400, "UNKNOWN_COUNTRY");
  }
  const created = await createRequest({
    customer_id: user.id,
    product_url: body.productUrl,
    title: body.title,
    country_code: body.countryCode,
    deadline: body.deadline,
  });
  return toSummary(created);
}

export async function closeRequest(
  user: UserRecord,
  id: string,
): Promise<RequestSummary> {
  const row = await findRequestById(id);
  if (!row) {
    throw new HttpError(404, "NOT_FOUND");
  }
  if (!user.is_admin && user.id !== row.customer_id) {
    throw new HttpError(403, "FORBIDDEN");
  }
  if (row.closed_at) {
    throw new HttpError(409, "REQUEST_CLOSED");
  }

  const closed = await withTransaction(async (tx) => {
    const accepted = await findAcceptedDealForRequest(id, tx);
    if (accepted && !user.is_admin) {
      throw new HttpError(409, "REQUEST_HAS_ORDER");
    }
    await declinePendingDealsForRequest(id, tx);
    return closeOpenRequest(id, new Date(), tx);
  });

  if (!closed) {
    throw new HttpError(409, "REQUEST_CLOSED");
  }
  return toSummary(closed);
}
