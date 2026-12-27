import { db } from "../../prisma/db.js";

export type QueryClient = {
  orm: typeof db.orm;
};

export type LedgerMove =
  | {
      type: "TOPUP";
      topupId: string;
      userId: string;
      amountMinor: number;
    }
  | {
      type: "HOLD" | "RELEASE" | "REFUND";
      orderId: string;
      userId: string;
      amountMinor: number;
    }
  | {
      type: "WITHDRAWAL_REQUEST" | "WITHDRAWAL_PAID" | "WITHDRAWAL_REJECTED";
      withdrawalId: string;
      userId: string;
      amountMinor: number;
    };

function client(tx?: QueryClient): QueryClient {
  return tx ?? db;
}

type EntryInput = {
  account: "GATEWAY_CASH" | "WALLET" | "HELD" | "WITHDRAWAL_PENDING";
  user_id: string | null;
  direction: "DEBIT" | "CREDIT";
  amount_minor: number;
};

function entriesFor(move: LedgerMove): EntryInput[] {
  switch (move.type) {
    case "TOPUP":
      return [
        {
          account: "GATEWAY_CASH",
          user_id: null,
          direction: "DEBIT",
          amount_minor: move.amountMinor,
        },
        {
          account: "WALLET",
          user_id: move.userId,
          direction: "CREDIT",
          amount_minor: move.amountMinor,
        },
      ];
    case "HOLD":
      return [
        {
          account: "WALLET",
          user_id: move.userId,
          direction: "DEBIT",
          amount_minor: move.amountMinor,
        },
        {
          account: "HELD",
          user_id: null,
          direction: "CREDIT",
          amount_minor: move.amountMinor,
        },
      ];
    case "RELEASE":
      return [
        {
          account: "HELD",
          user_id: null,
          direction: "DEBIT",
          amount_minor: move.amountMinor,
        },
        {
          account: "WALLET",
          user_id: move.userId,
          direction: "CREDIT",
          amount_minor: move.amountMinor,
        },
      ];
    case "REFUND":
      return [
        {
          account: "HELD",
          user_id: null,
          direction: "DEBIT",
          amount_minor: move.amountMinor,
        },
        {
          account: "WALLET",
          user_id: move.userId,
          direction: "CREDIT",
          amount_minor: move.amountMinor,
        },
      ];
    case "WITHDRAWAL_REQUEST":
      return [
        {
          account: "WALLET",
          user_id: move.userId,
          direction: "DEBIT",
          amount_minor: move.amountMinor,
        },
        {
          account: "WITHDRAWAL_PENDING",
          user_id: null,
          direction: "CREDIT",
          amount_minor: move.amountMinor,
        },
      ];
    case "WITHDRAWAL_PAID":
      return [
        {
          account: "WITHDRAWAL_PENDING",
          user_id: null,
          direction: "DEBIT",
          amount_minor: move.amountMinor,
        },
        {
          account: "GATEWAY_CASH",
          user_id: null,
          direction: "CREDIT",
          amount_minor: move.amountMinor,
        },
      ];
    case "WITHDRAWAL_REJECTED":
      return [
        {
          account: "WITHDRAWAL_PENDING",
          user_id: null,
          direction: "DEBIT",
          amount_minor: move.amountMinor,
        },
        {
          account: "WALLET",
          user_id: move.userId,
          direction: "CREDIT",
          amount_minor: move.amountMinor,
        },
      ];
  }
}

export async function recordLedgerMove(
  move: LedgerMove,
  tx?: QueryClient,
): Promise<void> {
  const created = await client(tx).orm.public.ledger_transactions.create({
    type: move.type,
    topup_id: move.type === "TOPUP" ? move.topupId : null,
    order_id:
      move.type === "HOLD" || move.type === "RELEASE" || move.type === "REFUND"
        ? move.orderId
        : null,
    withdrawal_id:
      move.type === "WITHDRAWAL_REQUEST" ||
      move.type === "WITHDRAWAL_PAID" ||
      move.type === "WITHDRAWAL_REJECTED"
        ? move.withdrawalId
        : null,
  });
  for (const entry of entriesFor(move)) {
    await client(tx).orm.public.ledger_entries.create({
      transaction_id: created.id,
      ...entry,
    });
  }
}

export async function availableBalanceMinor(
  userId: string,
  tx?: QueryClient,
): Promise<number> {
  const entries = await client(tx)
    .orm.public.ledger_entries.where({ user_id: userId, account: "WALLET" })
    .all();
  return entries.reduce((sum, entry) => {
    return entry.direction === "CREDIT"
      ? sum + entry.amount_minor
      : sum - entry.amount_minor;
  }, 0);
}
