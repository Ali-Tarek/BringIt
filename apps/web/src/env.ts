import { webEnvSchema } from "@bringit/shared";

export const webEnv = webEnvSchema.parse({
  VITE_API_URL: import.meta.env.VITE_API_URL,
});
