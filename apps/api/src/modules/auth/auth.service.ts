import type {
  ApiEnv,
  AuthSession,
  AuthUser,
  GoogleBody,
  Locale,
  LoginBody,
  RegisterBody,
} from "@bringit/shared";
import { HttpError } from "../../http/errors.js";
import type { GoogleTokenVerifier } from "./auth.google.js";
import {
  createOauthAccount,
  createRefreshTokenRow,
  createUser,
  findOauthAccount,
  findOauthAccountForUser,
  findRefreshTokenByHash,
  findUserByEmail,
  findUserById,
  lockRefreshTokenByHash,
  revokeAllRefreshTokensForUser,
  revokeRefreshToken,
  updateUserLocale,
  withTransaction,
  type UserRecord,
} from "./auth.repository.js";
import { hashPassword, verifyPassword } from "./password.js";
import {
  createAccessToken,
  createRefreshToken,
  hashRefreshToken,
} from "./tokens.js";

const GOOGLE_PROVIDER = "google";

export type IssuedSession = AuthSession & { refreshToken: string };

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function toAuthUser(user: UserRecord): AuthUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    preferredLocale: user.preferred_locale,
    isAdmin: user.is_admin,
  };
}

function asDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

async function issueSession(
  user: UserRecord,
  env: ApiEnv,
): Promise<IssuedSession> {
  const refreshToken = createRefreshToken();
  await createRefreshTokenRow({
    user_id: user.id,
    token_hash: hashRefreshToken(refreshToken),
    expires_at: new Date(Date.now() + env.REFRESH_TOKEN_TTL_SECONDS * 1000),
  });
  return {
    accessToken: await createAccessToken(
      user.id,
      user.is_admin,
      env.JWT_ACCESS_SECRET,
      env.ACCESS_TOKEN_TTL_SECONDS,
    ),
    user: toAuthUser(user),
    refreshToken,
  };
}

export async function register(
  body: RegisterBody,
  env: ApiEnv,
): Promise<IssuedSession> {
  const email = normalizeEmail(body.email);
  const existing = await findUserByEmail(email);
  if (existing) {
    throw new HttpError(409, "EMAIL_TAKEN");
  }
  try {
    const user = await createUser({
      name: body.name.trim(),
      email,
      password_hash: await hashPassword(body.password),
      preferred_locale: body.preferredLocale ?? "en",
    });
    return issueSession(user, env);
  } catch (error) {
    const raced = await findUserByEmail(email);
    if (raced) {
      throw new HttpError(409, "EMAIL_TAKEN");
    }
    throw error;
  }
}

export async function login(
  body: LoginBody,
  env: ApiEnv,
): Promise<IssuedSession> {
  const user = await findUserByEmail(normalizeEmail(body.email));
  if (!user?.password_hash) {
    throw new HttpError(401, "INVALID_CREDENTIALS");
  }
  const ok = await verifyPassword(body.password, user.password_hash);
  if (!ok) {
    throw new HttpError(401, "INVALID_CREDENTIALS");
  }
  return issueSession(user, env);
}

export async function refreshSession(
  refreshToken: string | undefined,
  env: ApiEnv,
): Promise<IssuedSession> {
  if (!refreshToken) {
    throw new HttpError(401, "INVALID_REFRESH_TOKEN");
  }
  const tokenHash = hashRefreshToken(refreshToken);

  const result = await withTransaction(async (tx) => {
    const row = await lockRefreshTokenByHash(tokenHash, tx);
    if (!row) {
      return { status: "invalid" as const };
    }
    if (row.revoked_at) {
      await revokeAllRefreshTokensForUser(row.user_id, tx);
      return { status: "reused" as const };
    }
    if (asDate(row.expires_at).getTime() <= Date.now()) {
      await revokeRefreshToken(row.id, tx);
      return { status: "invalid" as const };
    }

    await revokeRefreshToken(row.id, tx);
    const user = await findUserById(row.user_id, tx);
    if (!user) {
      return { status: "invalid" as const };
    }

    const nextRefresh = createRefreshToken();
    await createRefreshTokenRow(
      {
        user_id: user.id,
        token_hash: hashRefreshToken(nextRefresh),
        expires_at: new Date(Date.now() + env.REFRESH_TOKEN_TTL_SECONDS * 1000),
      },
      tx,
    );

    return {
      status: "ok" as const,
      session: {
        accessToken: await createAccessToken(
          user.id,
          user.is_admin,
          env.JWT_ACCESS_SECRET,
          env.ACCESS_TOKEN_TTL_SECONDS,
        ),
        user: toAuthUser(user),
        refreshToken: nextRefresh,
      },
    };
  });

  if (result.status === "reused") {
    throw new HttpError(401, "REFRESH_TOKEN_REUSED");
  }
  if (result.status === "invalid") {
    throw new HttpError(401, "INVALID_REFRESH_TOKEN");
  }
  return result.session;
}

export async function logout(refreshToken: string | undefined): Promise<void> {
  if (!refreshToken) {
    return;
  }
  const row = await findRefreshTokenByHash(hashRefreshToken(refreshToken));
  if (row && !row.revoked_at) {
    await revokeRefreshToken(row.id);
  }
}

async function readGoogleIdentity(
  body: GoogleBody,
  verifyGoogleIdToken: GoogleTokenVerifier,
) {
  let identity;
  try {
    identity = await verifyGoogleIdToken(body.idToken);
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    throw new HttpError(401, "INVALID_GOOGLE_TOKEN");
  }
  if (!identity.emailVerified) {
    throw new HttpError(401, "GOOGLE_EMAIL_UNVERIFIED");
  }
  return {
    ...identity,
    email: normalizeEmail(identity.email),
  };
}

export async function signInWithGoogle(
  body: GoogleBody,
  env: ApiEnv,
  verifyGoogleIdToken: GoogleTokenVerifier,
): Promise<IssuedSession> {
  const identity = await readGoogleIdentity(body, verifyGoogleIdToken);
  const linked = await findOauthAccount(GOOGLE_PROVIDER, identity.sub);
  if (linked) {
    const user = await findUserById(linked.user_id);
    if (!user) {
      throw new HttpError(401, "INVALID_GOOGLE_TOKEN");
    }
    return issueSession(user, env);
  }

  const existing = await findUserByEmail(identity.email);
  if (existing) {
    throw new HttpError(409, "GOOGLE_LINK_REQUIRED");
  }

  const user = await withTransaction(async (tx) => {
    const created = await createUser(
      {
        name: identity.name?.trim() || identity.email.split("@")[0] || "BringIt",
        email: identity.email,
        password_hash: null,
        preferred_locale: body.preferredLocale ?? "en",
      },
      tx,
    );
    await createOauthAccount(
      {
        user_id: created.id,
        provider: GOOGLE_PROVIDER,
        provider_user_id: identity.sub,
      },
      tx,
    );
    return created;
  });

  return issueSession(user, env);
}

export async function linkGoogle(
  user: UserRecord,
  body: GoogleBody,
  verifyGoogleIdToken: GoogleTokenVerifier,
): Promise<AuthUser> {
  const identity = await readGoogleIdentity(body, verifyGoogleIdToken);
  if (identity.email !== user.email) {
    throw new HttpError(409, "GOOGLE_EMAIL_MISMATCH");
  }

  const linked = await findOauthAccount(GOOGLE_PROVIDER, identity.sub);
  if (linked && linked.user_id !== user.id) {
    throw new HttpError(409, "GOOGLE_ALREADY_LINKED");
  }
  if (linked && linked.user_id === user.id) {
    return toAuthUser(user);
  }

  const existingForUser = await findOauthAccountForUser(user.id, GOOGLE_PROVIDER);
  if (existingForUser) {
    throw new HttpError(409, "GOOGLE_ALREADY_LINKED");
  }

  await createOauthAccount({
    user_id: user.id,
    provider: GOOGLE_PROVIDER,
    provider_user_id: identity.sub,
  });
  return toAuthUser(user);
}

export async function getMe(user: UserRecord): Promise<AuthUser> {
  return toAuthUser(user);
}

export async function updateMe(
  user: UserRecord,
  preferredLocale: Locale,
): Promise<AuthUser> {
  const updated = await updateUserLocale(user.id, preferredLocale);
  if (!updated) {
    throw new HttpError(401, "UNAUTHORIZED");
  }
  return toAuthUser(updated);
}
