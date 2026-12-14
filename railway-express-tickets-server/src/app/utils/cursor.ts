import { createHmac, timingSafeEqual } from "node:crypto";
import { Types } from "mongoose";

import { env } from "../config/env.ts";
import { AppError } from "../errors/AppError.ts";

/**
 * Opaque, signed, 24-hour list cursors (API_SPECIFICATION.md §1.1). The signature
 * uses the server secret so a client cannot forge a cursor into an arbitrary query
 * position, and the expiry makes copied pagination links short-lived.
 */

const CURSOR_TTL_MS = 24 * 60 * 60 * 1000;

interface CursorPayload {
  createdAt: string;
  id: string;
  expiresAt: number;
}

export interface DecodedCursor {
  createdAt: Date;
  id: Types.ObjectId;
}

function invalidCursor(): AppError {
  return new AppError("VALIDATION_ERROR", "Invalid or expired cursor.", {
    details: [{ path: "cursor", message: "Cursor is invalid or has expired. Start from the first page." }],
  });
}

function sign(payload: string): string {
  return createHmac("sha256", env.betterAuthSecret).update(payload).digest("base64url");
}

export function encodeCursor(createdAt: Date, id: string): string {
  const payload: CursorPayload = {
    createdAt: createdAt.toISOString(),
    id,
    expiresAt: Date.now() + CURSOR_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${encoded}.${sign(encoded)}`;
}

export function decodeCursor(cursor: string): DecodedCursor {
  const parts = cursor.split(".");
  if (parts.length !== 2) throw invalidCursor();

  const [encoded, signature] = parts;
  const expected = sign(encoded);
  const actualBuffer = Buffer.from(signature, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");

  if (
    actualBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(actualBuffer, expectedBuffer)
  ) {
    throw invalidCursor();
  }

  let parsed: Partial<CursorPayload>;
  try {
    parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<CursorPayload>;
  } catch {
    throw invalidCursor();
  }

  if (
    typeof parsed.createdAt !== "string" ||
    typeof parsed.id !== "string" ||
    typeof parsed.expiresAt !== "number" ||
    !Types.ObjectId.isValid(parsed.id) ||
    Number.isNaN(Date.parse(parsed.createdAt))
  ) {
    throw invalidCursor();
  }

  if (parsed.expiresAt < Date.now()) throw invalidCursor();

  return { createdAt: new Date(parsed.createdAt), id: new Types.ObjectId(parsed.id) };
}
