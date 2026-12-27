import type { ChatMessage, Deal } from "@bringit/shared";

export type ChatHub = {
  emitMessage(conversationId: string, message: ChatMessage): void;
  emitDeal(conversationId: string, deal: Deal): void;
};

let hub: ChatHub = {
  emitMessage() {
    // Tests and REST-only boots do not attach Socket.IO.
  },
  emitDeal() {
    // Tests and REST-only boots do not attach Socket.IO.
  },
};

export function setChatHub(next: ChatHub): void {
  hub = next;
}

export function getChatHub(): ChatHub {
  return hub;
}
