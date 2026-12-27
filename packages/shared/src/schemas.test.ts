import { describe, expect, it } from "vitest";
import {
  apiEnvSchema,
  DEFAULT_REQUESTS_PAGE_SIZE,
  healthResponseSchema,
  listRequestsQuerySchema,
  localeSchema,
  loginBodySchema,
  MAX_REQUESTS_PAGE_SIZE,
  registerBodySchema,
} from "./schemas.js";

describe("shared schemas", () => {
  it("accepts supported locales", () => {
    expect(localeSchema.parse("en")).toBe("en");
    expect(localeSchema.parse("ar")).toBe("ar");
  });

  it("rejects an unknown locale", () => {
    expect(localeSchema.safeParse("fr").success).toBe(false);
  });

  it("parses a healthy response", () => {
    expect(healthResponseSchema.parse({ status: "ok", db: "up" })).toEqual({
      status: "ok",
      db: "up",
    });
  });

  it("requires DATABASE_URL", () => {
    expect(apiEnvSchema.safeParse({ PORT: "4000" }).success).toBe(false);
  });

  it("accepts a register body", () => {
    expect(
      registerBodySchema.parse({
        name: "Nour",
        email: "nour@example.com",
        password: "correct-horse",
        preferredLocale: "ar",
      }),
    ).toMatchObject({ email: "nour@example.com" });
  });

  it("rejects a short password", () => {
    expect(
      loginBodySchema.safeParse({
        email: "nour@example.com",
        password: "",
      }).success,
    ).toBe(false);
  });

  it("defaults request list paging", () => {
    expect(listRequestsQuerySchema.parse({})).toEqual({
      page: 1,
      pageSize: DEFAULT_REQUESTS_PAGE_SIZE,
    });
  });

  it("rejects request list paging outside the allowed range", () => {
    expect(listRequestsQuerySchema.safeParse({ page: "0" }).success).toBe(false);
    expect(
      listRequestsQuerySchema.safeParse({
        pageSize: String(MAX_REQUESTS_PAGE_SIZE + 1),
      }).success,
    ).toBe(false);
  });
});
