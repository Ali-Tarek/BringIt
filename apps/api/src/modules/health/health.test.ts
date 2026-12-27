import "dotenv/config";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import { db } from "../../prisma/db.js";

describe("GET /health", () => {
  afterAll(async () => {
    await db.close();
  });

  it("returns ok when the database is reachable", async () => {
    const response = await request(createApp())
      .get("/health")
      .set("Origin", "http://localhost:5173");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok", db: "up" });
  });
});
