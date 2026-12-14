import type { NextFunction, Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";

import { env } from "../config/env.ts";
import { AppError } from "../errors/AppError.ts";
import { auth } from "../lib/auth.ts";
import type { UserRole } from "../modules/user/user.interface.ts";
import { toRole } from "../modules/user/user.service.ts";

/**
 * The verified caller, attached by `requireAuth`. Nothing here is read from the
 * request body or headers by a controller; it is always derived from the session
 * document the API itself holds (SECURITY.md §4).
 */
export interface AuthContext {
  userId: string;
  sessionId: string;
  name: string;
  email: string;
  role: UserRole;
}

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Resolves the Better Auth session for this request and fails closed. A missing,
 * expired or unreadable session is always `401`, never an anonymous caller.
 */
export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  let session: Awaited<ReturnType<typeof auth.api.getSession>>;

  try {
    session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  } catch {
    // A garbage or expired cookie must not fall through as an anonymous request.
    throw new AppError("UNAUTHENTICATED", "Your session has expired. Sign in again.");
  }

  if (!session) {
    throw new AppError("UNAUTHENTICATED", "Sign in to continue.");
  }

  req.auth = {
    userId: session.user.id,
    sessionId: session.session.id,
    name: session.user.name,
    email: session.user.email,
    role: toRole(session.user.role),
  };

  // Authenticated responses are never cacheable (API_SPECIFICATION.md §1).
  res.setHeader("Cache-Control", "private, no-store");
  next();
}

/** Route guard for a role allowlist. Hiding UI is not authorization; this is. */
export function requireRole(...allowed: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const actor = getAuthContext(req);

    if (!allowed.includes(actor.role)) {
      throw new AppError("FORBIDDEN", "You do not have access to this resource.");
    }

    next();
  };
}

/**
 * CSRF defence for state-changing requests. Browsers attach `Origin` to cross-site
 * mutating requests, so an origin outside the allowlist is rejected. `Sec-Fetch-Site`
 * is checked too when the browser sends it. Native clients that send neither are not
 * a CSRF vector, because they cannot borrow the victim's browser cookies.
 */
export function requireTrustedOrigin(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!UNSAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  const origin = req.get("origin");
  if (origin && !env.clientOrigins.includes(origin)) {
    throw new AppError("FORBIDDEN", "This origin is not allowed to change data.");
  }

  if (req.get("sec-fetch-site") === "cross-site") {
    throw new AppError("FORBIDDEN", "Cross-site requests cannot change data.");
  }

  next();
}

/** Narrow helper so controllers never need a non-null assertion. */
export function getAuthContext(req: Request): AuthContext {
  if (!req.auth) {
    throw new AppError("UNAUTHENTICATED", "Sign in to continue.");
  }
  return req.auth;
}
