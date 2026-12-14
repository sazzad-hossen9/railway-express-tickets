import type { AuthSession } from "../../lib/auth.ts";
import type { MeDto, UserRole } from "./user.interface.ts";

const ROLES: readonly UserRole[] = ["passenger", "counter_staff", "admin"];

/**
 * Narrow whatever the admin plugin stored on `user.role` to a known role. A missing
 * or unrecognised value degrades to the least privileged role instead of failing open.
 */
export function toRole(value: unknown): UserRole {
  return ROLES.includes(value as UserRole) ? (value as UserRole) : "passenger";
}

/**
 * Maps a verified Better Auth session to the public profile. The session document is
 * never returned directly — it carries IP, user agent and token-adjacent fields.
 */
export function toMe(session: AuthSession): MeDto {
  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    role: toRole(session.user.role),
    emailVerified: session.user.emailVerified,
  };
}
