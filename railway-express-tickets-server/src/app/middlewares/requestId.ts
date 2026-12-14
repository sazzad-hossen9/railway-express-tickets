import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

/**
 * Attaches a request id to every response so logs and client error reports can be
 * correlated without logging PII (AGENTS.md invariant 10). Honours an upstream id
 * when a proxy already assigned one.
 */
export function requestId(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.get("x-request-id");
  const id = incoming && incoming.length <= 100 ? incoming : `req_${randomUUID()}`;

  res.locals.requestId = id;
  res.setHeader("X-Request-Id", id);
  next();
}
