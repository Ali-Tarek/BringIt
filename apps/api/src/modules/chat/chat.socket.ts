import type { Server as HttpServer } from "node:http";
import type { ApiEnv } from "@bringit/shared";
import { Server } from "socket.io";
import { findUserById } from "../auth/auth.repository.js";
import { verifyAccessToken } from "../auth/tokens.js";
import { setChatHub } from "./chat.hub.js";
import { assertCanReadConversation } from "./chat.service.js";

export function attachChatSocket(httpServer: HttpServer, env: ApiEnv): Server {
  const io = new Server(httpServer, {
    cors: { origin: env.WEB_ORIGIN },
  });

  io.use(async (socket, next) => {
    try {
      const raw = socket.handshake.auth?.token;
      const token = typeof raw === "string" ? raw : undefined;
      if (!token) {
        next(new Error("UNAUTHORIZED"));
        return;
      }
      const payload = await verifyAccessToken(token, env.JWT_ACCESS_SECRET);
      if (!payload) {
        next(new Error("UNAUTHORIZED"));
        return;
      }
      const user = await findUserById(payload.sub);
      if (!user) {
        next(new Error("UNAUTHORIZED"));
        return;
      }
      socket.data.user = user;
      next();
    } catch (error) {
      next(error instanceof Error ? error : new Error("UNAUTHORIZED"));
    }
  });

  io.on("connection", (socket) => {
    socket.on("join", async (conversationId: unknown, ack?: (ok: boolean) => void) => {
      try {
        if (typeof conversationId !== "string") {
          ack?.(false);
          return;
        }
        await assertCanReadConversation(socket.data.user, conversationId);
        await socket.join(`conversation:${conversationId}`);
        ack?.(true);
      } catch {
        ack?.(false);
      }
    });
  });

  setChatHub({
    emitMessage(conversationId, message) {
      io.to(`conversation:${conversationId}`).emit("message", message);
    },
    emitDeal(conversationId, deal) {
      io.to(`conversation:${conversationId}`).emit("deal", deal);
    },
  });

  return io;
}
