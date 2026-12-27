import { optionalFilters } from "@prisma/orm-postgres/orm-client";
import { db } from "../../prisma/db.js";

export type QueryClient = {
  orm: typeof db.orm;
};

export type RequestRecord = {
  id: string;
  customer_id: string;
  product_url: string;
  title: string;
  country_code: string;
  deadline: Date | string;
  created_at: Date | string;
  closed_at: Date | string | null;
};

export type CountryRecord = {
  code: string;
  name_en: string;
  name_ar: string;
};

function client(tx?: QueryClient): QueryClient {
  return tx ?? db;
}

function openRequests(countryCode?: string) {
  return db.orm.public.requests
    .where({ closed_at: null })
    .with(optionalFilters({ country_code: countryCode }));
}

export async function listOpenRequests(
  countryCode: string | undefined,
  paging: { limit: number; offset: number },
): Promise<RequestRecord[]> {
  return openRequests(countryCode)
    .orderBy([(row) => row.created_at.desc(), (row) => row.id.desc()])
    .offset(paging.offset)
    .limit(paging.limit)
    .all();
}

export async function countOpenRequests(countryCode?: string): Promise<number> {
  const result = await openRequests(countryCode).aggregate((agg) => ({
    total: agg.count(),
  }));
  return result.total;
}

export async function findRequestById(id: string): Promise<RequestRecord | null> {
  return db.orm.public.requests.where({ id }).first();
}

export async function findCountry(code: string) {
  return db.orm.public.countries.where({ code }).first();
}

export async function listCountries(): Promise<CountryRecord[]> {
  return db.orm.public.countries.orderBy((row) => row.name_en.asc()).all();
}

export async function createRequest(input: {
  customer_id: string;
  product_url: string;
  title: string;
  country_code: string;
  deadline: string;
}): Promise<RequestRecord> {
  return db.orm.public.requests.create(input);
}

export async function closeOpenRequest(
  id: string,
  closedAt: Date,
  tx?: QueryClient,
): Promise<RequestRecord | null> {
  return client(tx)
    .orm.public.requests.where({ id, closed_at: null })
    .updateFirst({ closed_at: closedAt });
}

export async function findAcceptedDealForRequest(
  requestId: string,
  tx?: QueryClient,
): Promise<{ id: string } | null> {
  const conversations = await client(tx)
    .orm.public.conversations.where({ request_id: requestId })
    .all();
  for (const conversation of conversations) {
    const accepted = await client(tx)
      .orm.public.deals.where({
        conversation_id: conversation.id,
        status: "ACCEPTED",
      })
      .first();
    if (accepted) {
      return accepted;
    }
  }
  return null;
}

export async function declinePendingDealsForRequest(
  requestId: string,
  tx?: QueryClient,
): Promise<void> {
  const conversations = await client(tx)
    .orm.public.conversations.where({ request_id: requestId })
    .all();
  for (const conversation of conversations) {
    await client(tx)
      .orm.public.deals.where({
        conversation_id: conversation.id,
        status: "PENDING",
      })
      .updateAll({ status: "DECLINED" });
  }
}

export async function withTransaction<T>(
  fn: (tx: QueryClient) => Promise<T>,
): Promise<T> {
  return db.transaction((tx) => fn(tx));
}
