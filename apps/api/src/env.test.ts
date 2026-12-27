import { describe, expect, it } from "vitest";
import { loadEnv } from "./env.js";

describe("loadEnv", () => {
  it("parses a valid environment", () => {
    expect(
      loadEnv({
        DATABASE_URL: "postgresql://bringit:bringit@localhost:5432/bringit",
        PORT: "4000",
        NODE_ENV: "test",
        JWT_ACCESS_SECRET: "test-secret-test-secret-test-secret",
        GOOGLE_CLIENT_ID: "test-google-client-id",
        WEB_ORIGIN: "http://localhost:5173",
        FILE_ENCRYPTION_KEY:
          "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        PAYMOB_HMAC_SECRET: "test-hmac-secret",
      }),
    ).toMatchObject({
      PORT: 4000,
      NODE_ENV: "test",
    });
  });

  it("rejects a missing DATABASE_URL", () => {
    expect(() => loadEnv({ PORT: "4000" })).toThrow();
  });
});
