import type { Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";

import { AppError } from "../../errors/AppError.ts";
import { auth } from "../../lib/auth.ts";
import { toMe } from "./user.service.ts";

/**
 * `GET /api/v1/me` — the one endpoint the Next app calls to learn who the caller is.
 * Session verification happens here, in the API, because only the API holds the
 * secret and the session store (ARCHITECTURE_RECONCILIATION.md §7).
 */
const getMe = async (req: Request, res: Response): Promise<void> => {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });

  if (!session) {
    throw new AppError("UNAUTHENTICATED", "Sign in to continue.");
  }

  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).json({ data: toMe(session) });
};

export default { getMe };
