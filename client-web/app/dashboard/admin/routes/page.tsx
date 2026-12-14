import type { Metadata } from "next"
import { Route } from "lucide-react"

import { ComingSoon } from "@/components/dashboard/coming-soon"
import { requireDashboardRole } from "@/lib/dashboard-guard"

export const metadata: Metadata = {
  title: "Routes · RailBondhu",
  robots: { index: false, follow: false },
}

export default async function AdminRoutesPage() {
  await requireDashboardRole(["admin"], "/dashboard/admin/routes")

  return (
    <ComingSoon
      eyebrow="Catalogue · Admin"
      title="Routes"
      description="A route is an ordered list of stops with distances and arrival/departure offsets from the origin."
      icon={Route}
      task="T-0302"
      planned={[
        "Create a route and replace its stop order in one operation.",
        "Distance and offset validation so timings stay monotonic.",
        "Stops over 409 when future trips already use the route.",
        "Search and filter routes by code, origin and destination.",
      ]}
    />
  )
}
