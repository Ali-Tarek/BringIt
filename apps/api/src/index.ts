import "dotenv/config";
import { createApp } from "./app.js";
import { loadEnv } from "./env.js";
import { db } from "./prisma/db.js";

const env = loadEnv();
const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`API listening on ${env.PORT}`);
});

async function shutdown() {
  server.close();
  await db.close();
}

process.on("SIGINT", () => {
  void shutdown();
});
process.on("SIGTERM", () => {
  void shutdown();
});
