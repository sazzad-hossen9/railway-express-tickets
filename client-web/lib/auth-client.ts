"use client"

import { createAuthClient } from "better-auth/react"
import { adminClient } from "better-auth/client/plugins"
import { createAccessControl } from "better-auth/plugins/access"
import { defaultStatements } from "better-auth/plugins/admin/access"

/**
 * Browser-side Better Auth client only.
 *
 * The server instance, the Mongo adapter and `BETTER_AUTH_SECRET` live in the Express
 * API; this client just talks to `/api/auth/*` there with credentials so the HttpOnly
 * session cookie is stored against the API origin. Next never verifies that cookie
 * locally — it asks `GET /api/v1/me`.
 */

/**
 * These role definitions exist here so the admin client can type our custom roles
 * (`passenger`, `counter_staff`, `admin`) instead of Better Auth's built-in pair.
 * Keep them in sync with `railway-express-tickets-server/src/app/lib/auth.ts`; the
 * server remains the only place that enforces them.
 */
const ac = createAccessControl(defaultStatements)

const roles = {
  passenger: ac.newRole({ user: [], session: [] }),
  counter_staff: ac.newRole({ user: [], session: [] }),
  admin: ac.newRole({
    user: [
      "create",
      "list",
      "set-role",
      "ban",
      "delete",
      "set-password",
      "set-email",
      "set-phone",
      "get",
      "update",
    ],
    session: ["list", "revoke", "delete"],
  }),
}

export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000",
  fetchOptions: {
    credentials: "include",
  },
  plugins: [adminClient({ ac, roles })],
})
