import { describe, expect, it } from "vitest";
import { apiEnvSchema, healthResponseSchema, localeSchema } from "./schemas.js";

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
});
