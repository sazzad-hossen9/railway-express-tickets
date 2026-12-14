import type { NextFunction, Request, Response } from "express";
import { AppError } from "../errors/AppError.ts";

/**
 * Terminal 404 handler. Runs when no route matched, so unknown paths still get the
 * documented error envelope instead of Express' HTML page.
 */
export function notFound(req: Request, _res: Response, next: NextFunction): void {
  next(
    new AppError("NOT_FOUND", `No route matches ${req.method} ${req.path}.`),
  );
}
