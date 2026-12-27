import "dotenv/config";
import { createServer } from "node:http";
import { createApp } from "./app.js";
import { loadEnv } from "./env.js";
import { startVerificationCleanupJob } from "./jobs/verification-cleanup.js";
import { attachChatSocket } from "./modules/chat/chat.socket.js";
import { db } from "./prisma/db.js";
import { createStorageProvider } from "./storage/index.js";

const env = loadEnv();
const storage = createStorageProvider(env);
const app = createApp({ env, storage });
const server = createServer(app);
const io = attachChatSocket(server, env);

startVerificationCleanupJob(storage);

server.listen(env.PORT, () => {
  console.log(`API listening on ${env.PORT}`);
});

async function shutdown() {
  io.close();
  server.close();
  await db.close();
}

process.on("SIGINT", () => {
  void shutdown();
});
process.on("SIGTERM", () => {
  void shutdown();
});
