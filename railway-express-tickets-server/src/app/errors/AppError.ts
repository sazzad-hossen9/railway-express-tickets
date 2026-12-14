/**
 * Error codes from `docs/API_SPECIFICATION.md` §1.3. The client switches on these,
 * so they are part of the contract: add a code only with a doc change.
 */
export type ErrorCode =
  | "VALIDATION_ERROR"
  | "INVALID_TICKET"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "PAYMENT_DECLINED"
  | "SEAT_UNAVAILABLE"
  | "STATE_CONFLICT"
  | "BOOKING_EXPIRED"
  | "IDEMPOTENCY_MISMATCH"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR"
  | "GATEWAY_UNAVAILABLE";

const DEFAULT_STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  INVALID_TICKET: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  PAYMENT_DECLINED: 402,
  SEAT_UNAVAILABLE: 409,
  STATE_CONFLICT: 409,
  BOOKING_EXPIRED: 410,
  IDEMPOTENCY_MISMATCH: 422,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
  GATEWAY_UNAVAILABLE: 502,
};

export interface AppErrorOptions {
  statusCode?: number;
  /** Safe for the client: validation field list, conflicting seat ids, etc. */
  details?: unknown;
  cause?: unknown;
}

/**
 * A failure the API chose to return. Anything else that escapes a handler becomes a
 * generic `INTERNAL_ERROR` in the error middleware, so stack traces and driver
 * messages never reach the client.
 */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly statusCode: number;
  readonly details: unknown;

  constructor(code: ErrorCode, message: string, options: AppErrorOptions = {}) {
    super(message, { cause: options.cause });
    this.name = "AppError";
    this.code = code;
    this.statusCode = options.statusCode ?? DEFAULT_STATUS[code];
    this.details = options.details;
  }
}
