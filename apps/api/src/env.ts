import { apiEnvSchema, type ApiEnv } from "@bringit/shared";

export function loadEnv(source: NodeJS.ProcessEnv = process.env): ApiEnv {
  return apiEnvSchema.parse(source);
}
