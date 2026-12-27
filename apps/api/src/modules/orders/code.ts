import { randomInt, timingSafeEqual } from "node:crypto";
import {
  decryptBuffer,
  encryptBuffer,
  parseEncryptionKey,
} from "../../storage/index.js";

export const MAX_CODE_ATTEMPTS = 5;

export function generateDeliveryCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function encryptDeliveryCode(code: string, hexKey: string): string {
  return encryptBuffer(
    Buffer.from(code, "utf8"),
    parseEncryptionKey(hexKey),
  ).toString("base64");
}

export function decryptDeliveryCode(payload: string, hexKey: string): string {
  return decryptBuffer(
    Buffer.from(payload, "base64"),
    parseEncryptionKey(hexKey),
  ).toString("utf8");
}

export function deliveryCodesMatch(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}
