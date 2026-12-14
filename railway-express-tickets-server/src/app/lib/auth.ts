import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { admin } from "better-auth/plugins";
import { createAccessControl } from "better-auth/plugins/access";
import { defaultStatements } from "better-auth/plugins/admin/access";
import { haveIBeenPwned } from "better-auth/plugins/haveibeenpwned";

import { db, mongoClient } from "../config/db.ts";
import { env } from "../config/env.ts";

/**
 * The only Better Auth instance in the platform (SECURITY.md §4).
 *
 * It runs inside the Express API, owns the `user`, `session`, `account` and
 * `verification` collections, and issues the session cookie. The Next app never
 * imports this file, the Mongo adapter or `BETTER_AUTH_SECRET`.
 */

const ac = createAccessControl(defaultStatements);

/**
 * Roles are assigned server-side only. Sign-up always produces `passenger`; staff
 * accounts are created or promoted by an admin through the admin plugin.
 *
 * Only `admin` is an admin role. `counter_staff` intentionally has no admin-plugin
 * permissions yet: operator screens will get their own guarded endpoints instead of
 * reusing user administration.
 */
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
};

const SEVEN_DAYS = 60 * 60 * 24 * 7;
const ONE_DAY = 60 * 60 * 24;

export const auth = betterAuth({
  appName: "RailBondhu",
  baseURL: env.betterAuthUrl,
  secret: env.betterAuthSecret,
  database: mongodbAdapter(db, { client: mongoClient }),
  trustedOrigins: [...env.clientOrigins],
  telemetry: { enabled: false },

  emailAndPassword: {
    enabled: true,
    // SECURITY.md §4: 10 characters minimum. Breach checks live in the plugin below.
    minPasswordLength: 10,
    // Email verification is not required to book in v1 (assumption A11). It is still
    // recommended before sign-in and required for password reset.
    requireEmailVerification: false,
  },

  user: {
    additionalFields: {
      phoneNumber: {
        type: "string",
        required: false,
        input: true,
      },
    },
  },

  session: {
    expiresIn: SEVEN_DAYS,
    updateAge: ONE_DAY,
    freshAge: ONE_DAY,
  },

  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      "/sign-up/email": { window: 60, max: 5 },
      "/sign-in/email": { window: 10, max: 3 },
    },
  },

  advanced: {
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "lax",
      secure: env.isProduction,
      path: "/",
    },
    // Cross-subdomain cookies need a real parent domain. Locally the cookie stays
    // host-only on `localhost`, which already works across ports.
    ...(env.cookieDomain
      ? { crossSubDomainCookies: { enabled: true, domain: env.cookieDomain } }
      : {}),
  },

  plugins: [
    admin({
      defaultRole: "passenger",
      adminRoles: ["admin"],
      ac,
      roles,
    }),
    haveIBeenPwned({ enabled: env.passwordBreachCheck }),
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
