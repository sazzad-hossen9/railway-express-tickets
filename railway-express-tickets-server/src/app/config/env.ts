import "dotenv/config";

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function optional(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

const nodeEnv = process.env.NODE_ENV ?? "development";
const port = Number(process.env.PORT ?? 5000);

/**
 * Process configuration, read once at boot.
 *
 * Auth is hosted by this API only (see SECURITY.md §4); the web app never receives
 * `DB_URL` or `BETTER_AUTH_SECRET`.
 */
export const env = {
  nodeEnv,
  isProduction: nodeEnv === "production",
  port,
  dbUrl: required("DB_URL"),
  betterAuthSecret: required("BETTER_AUTH_SECRET"),
  betterAuthUrl: optional("BETTER_AUTH_URL") ?? `http://localhost:${port}`,
  /** Comma-separated, exact origins. Credentials are only sent to these. */
  clientOrigins: (optional("CLIENT_ORIGIN") ?? "http://localhost:3000")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  /** Parent domain for the shared session cookie. Unset locally so the cookie stays host-only. */
  cookieDomain: optional("COOKIE_DOMAIN"),
  /**
   * Check new passwords against Have I Been Pwned (SECURITY.md §4). On by default;
   * set `PASSWORD_BREACH_CHECK=false` when the box has no outbound network access.
   */
  passwordBreachCheck: optional("PASSWORD_BREACH_CHECK") !== "false",
} as const;
