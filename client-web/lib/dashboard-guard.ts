import { redirect } from "next/navigation"

import { loadProfile, type Profile } from "@/lib/profile"
import type { UserRole } from "@/lib/roles"

/**
 * Server-side page guard. The dashboard layout already requires a session; this adds
 * the role decision for a single screen. It fails closed: an anonymous or failed
 * profile read goes to sign-in, and a signed-in account without the role goes back to
 * the overview. The API still enforces the same rules on every request.
 */
export async function requireDashboardRole(
  allowed: readonly UserRole[],
  nextPath: string,
): Promise<Profile> {
  const user = await loadProfile()
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(nextPath)}`)
  if (!allowed.includes(user.role)) redirect("/dashboard")
  return user
}
