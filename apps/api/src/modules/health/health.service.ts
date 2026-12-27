import type { HealthResponse } from "@bringit/shared";
import { pingDatabase } from "./health.repository.js";

export async function getHealth(): Promise<HealthResponse> {
  try {
    await pingDatabase();
    return { status: "ok", db: "up" };
  } catch {
    return { status: "error", db: "down" };
  }
}
