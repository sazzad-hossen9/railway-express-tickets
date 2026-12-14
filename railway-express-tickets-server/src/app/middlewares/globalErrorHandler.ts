import type { NextFunction, Request, Response } from "express";
import { AppError, type ErrorCode } from "../errors/AppError.ts";

interface ErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    details?: unknown;
    requestId?: string;
  };
}

function isBodyParserError(error: unknown): error is SyntaxError & { status: number } {
  return (
    error instanceof SyntaxError &&
    "status" in error &&
    typeof (error as { status?: unknown }).status === "number"
  );
}

/**
 * Single exit point for failures: `AppError` keeps its code and message, everything
 * else collapses to `INTERNAL_ERROR` (API_SPECIFICATION.md §1.3). The stack is logged
 * with a request id only — never returned, never includes request bodies.
 */
export function globalErrorHandler(
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  // A response already started (for example a streamed download) cannot be rewritten.
  if (res.headersSent) {
    next(error);
    return;
  }

  const requestId = typeof res.locals.requestId === "string" ? res.locals.requestId : undefined;

  let appError: AppError;

  if (error instanceof AppError) {
    appError = error;
  } else if (isBodyParserError(error)) {
    // Malformed JSON from express.json().
    appError = new AppError("VALIDATION_ERROR", "Request body is not valid JSON.");
  } else {
    console.error(
      `[${requestId ?? "no-request-id"}] ${req.method} ${req.originalUrl} failed:`,
      error instanceof Error ? error.stack ?? error.message : error,
    );
    appError = new AppError("INTERNAL_ERROR", "Something went wrong. Please try again.");
  }

  if (appError.statusCode === 429 && appError.details && typeof appError.details === "object") {
    const retryAfter = (appError.details as { retryAfter?: unknown }).retryAfter;
    if (typeof retryAfter === "number") {
      res.setHeader("Retry-After", String(retryAfter));
    }
  }

  const body: ErrorBody = {
    error: {
      code: appError.code,
      message: appError.message,
      ...(appError.details === undefined ? {} : { details: appError.details }),
      ...(requestId ? { requestId } : {}),
    },
  };

  res.status(appError.statusCode).json(body);
}
