import { describe, expect, it } from "vitest";
import { loadEnv } from "./env.js";

describe("loadEnv", () => {
  it("parses a valid environment", () => {
    expect(
      loadEnv({
        DATABASE_URL: "postgresql://bringit:bringit@localhost:5432/bringit",
        PORT: "4000",
        NODE_ENV: "test",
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
