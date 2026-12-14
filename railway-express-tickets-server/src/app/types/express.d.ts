import type { AuthContext } from "../middlewares/auth.ts";

declare global {
  namespace Express {
    interface Request {
      /** Set by `requireAuth`; undefined on unauthenticated routes. */
      auth?: AuthContext;
    }
  }
}

export {};
