import sharp from "sharp";
import { HttpError } from "../http/errors.js";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export type DetectedImage = {
  mime: "image/jpeg" | "image/png";
};

function detectImage(buffer: Buffer): DetectedImage | null {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { mime: "image/jpeg" };
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: "image/png" };
  }
  return null;
}

export function detectStoredImageMime(
  buffer: Buffer,
): "image/jpeg" | "image/png" {
  return detectImage(buffer)?.mime ?? "image/jpeg";
}

export async function normalizeIdImage(buffer: Buffer): Promise<Buffer> {
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    throw new HttpError(400, buffer.length > MAX_IMAGE_BYTES ? "FILE_TOO_LARGE" : "INVALID_IMAGE");
  }
  const detected = detectImage(buffer);
  if (!detected) {
    throw new HttpError(400, "INVALID_IMAGE");
  }

  try {
    const image = sharp(buffer, { failOn: "truncated" }).rotate();
    const encoded =
      detected.mime === "image/png"
        ? await image.png().toBuffer()
        : await image.jpeg({ quality: 85, mozjpeg: true }).toBuffer();
    if (encoded.length > MAX_IMAGE_BYTES) {
      throw new HttpError(400, "FILE_TOO_LARGE");
    }
    return encoded;
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    throw new HttpError(400, "INVALID_IMAGE");
  }
}
