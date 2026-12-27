import cron from "node-cron";
import type { StorageProvider } from "../storage/index.js";
import { deleteExpiredVerificationFiles } from "../modules/verification/verification.service.js";

export async function runVerificationCleanup(
  storage: StorageProvider,
): Promise<number> {
  return deleteExpiredVerificationFiles(storage);
}

export function startVerificationCleanupJob(storage: StorageProvider): void {
  void runVerificationCleanup(storage).catch((error: unknown) => {
    console.error(error);
  });
  cron.schedule("0 3 * * *", () => {
    void runVerificationCleanup(storage).catch((error: unknown) => {
      console.error(error);
    });
  });
}
