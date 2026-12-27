import { db } from "../../prisma/db.js";

export type UserRecord = {
  id: string;
  name: string;
  email: string;
  password_hash: string | null;
  preferred_locale: "en" | "ar";
  is_admin: boolean;
};

export type RefreshTokenRecord = {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: Date | string;
  revoked_at: Date | string | null;
};

type QueryClient = {
  orm: typeof db.orm;
};

function client(tx?: QueryClient): QueryClient {
  return tx ?? db;
}

export async function findUserByEmail(
  email: string,
  tx?: QueryClient,
): Promise<UserRecord | null> {
  return client(tx).orm.public.users.where({ email }).first();
}

export async function findUserById(
  id: string,
  tx?: QueryClient,
): Promise<UserRecord | null> {
  return client(tx).orm.public.users.where({ id }).first();
}

export async function createUser(
  input: {
    name: string;
    email: string;
    password_hash: string | null;
    preferred_locale: "en" | "ar";
  },
  tx?: QueryClient,
): Promise<UserRecord> {
  return client(tx).orm.public.users.create({
    ...input,
    is_admin: false,
  });
}

export async function updateUserLocale(
  userId: string,
  preferred_locale: "en" | "ar",
): Promise<UserRecord | null> {
  return db.orm.public.users
    .where({ id: userId })
    .updateFirst({ preferred_locale });
}

export async function findOauthAccount(
  provider: string,
  providerUserId: string,
  tx?: QueryClient,
) {
  return client(tx)
    .orm.public.oauth_accounts.where({
      provider,
      provider_user_id: providerUserId,
    })
    .first();
}

export async function findOauthAccountForUser(
  userId: string,
  provider: string,
  tx?: QueryClient,
) {
  return client(tx)
    .orm.public.oauth_accounts.where({ user_id: userId, provider })
    .first();
}

export async function createOauthAccount(
  input: {
    user_id: string;
    provider: string;
    provider_user_id: string;
  },
  tx?: QueryClient,
) {
  return client(tx).orm.public.oauth_accounts.create(input);
}

export async function createRefreshTokenRow(
  input: {
    user_id: string;
    token_hash: string;
    expires_at: Date;
  },
  tx?: QueryClient,
) {
  return client(tx).orm.public.refresh_tokens.create(input);
}

export async function findRefreshTokenByHash(
  tokenHash: string,
  tx?: QueryClient,
): Promise<RefreshTokenRecord | null> {
  return client(tx).orm.public.refresh_tokens.where({ token_hash: tokenHash }).first();
}

export async function lockRefreshTokenByHash(
  tokenHash: string,
  tx: QueryClient,
): Promise<RefreshTokenRecord | null> {
  return tx.orm.public.refresh_tokens
    .where({ token_hash: tokenHash })
    .forUpdate()
    .first();
}

export async function revokeRefreshToken(
  id: string,
  tx?: QueryClient,
): Promise<void> {
  await client(tx)
    .orm.public.refresh_tokens.where({ id })
    .updateFirst({ revoked_at: new Date() });
}

export async function revokeAllRefreshTokensForUser(
  userId: string,
  tx?: QueryClient,
): Promise<void> {
  await client(tx)
    .orm.public.refresh_tokens.where({ user_id: userId })
    .updateAll({ revoked_at: new Date() });
}

export async function withTransaction<T>(
  fn: (tx: QueryClient) => Promise<T>,
): Promise<T> {
  return db.transaction((tx) => fn(tx));
}
