import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { RoleManager } from "@/components/dashboard/role-manager"
import { loadProfile } from "@/lib/profile"

export const metadata: Metadata = {
  title: "Users & roles · RailBondhu",
  description: "Promote or demote a RailBondhu account.",
  robots: { index: false, follow: false },
}

/**
 * Open to every signed-in account for now, as requested. The layout already requires
 * a session; the API still requires an administrator for the role calls themselves.
 */
export default async function AdminUsersPage() {
  const user = await loadProfile()
  if (!user) redirect("/sign-in?next=/dashboard/admin/users")

  return <RoleManager currentUser={{ id: user.id, role: user.role }} />
}
