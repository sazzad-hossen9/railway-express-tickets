import type { Metadata } from "next"

import { TrainsManager } from "@/components/dashboard/trains-manager"
import { requireDashboardRole } from "@/lib/dashboard-guard"

export const metadata: Metadata = {
  title: "Trains · RailBondhu",
  description: "Add and manage trains you operate.",
  robots: { index: false, follow: false },
}

/**
 * Operators (`counter_staff`) and admins may open this screen. A passenger is sent
 * back to the overview; the API independently rejects every train request from a
 * passenger with 403.
 */
export default async function AdminTrainsPage() {
  const user = await requireDashboardRole(["admin", "counter_staff"], "/dashboard/admin/trains")

  return <TrainsManager currentUser={{ id: user.id, role: user.role }} />
}
