import { redirect } from "next/navigation"

import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { loadProfile } from "@/lib/profile"

/**
 * Guard for every `/dashboard/*` route. The check happens against the API with the
 * forwarded cookie; Next never inspects the session cookie itself. A later step adds
 * role checks on top, but authentication is already enforced here.
 */
export default async function DashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await loadProfile()
  if (!user) redirect("/sign-in?next=/dashboard")

  return <DashboardShell user={user}>{children}</DashboardShell>
}
