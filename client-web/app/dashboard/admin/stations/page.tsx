import type { Metadata } from "next"
import { MapPin } from "lucide-react"

import { ComingSoon } from "@/components/dashboard/coming-soon"
import { requireDashboardRole } from "@/lib/dashboard-guard"

export const metadata: Metadata = {
  title: "Stations · RailBondhu",
  robots: { index: false, follow: false },
}

export default async function AdminStationsPage() {
  await requireDashboardRole(["admin"], "/dashboard/admin/stations")

  return (
    <ComingSoon
      eyebrow="Catalogue · Admin"
      title="Stations"
      description="Stations are the anchors for routes and search. Each one carries an English and Bangla name, a city and an active flag."
      icon={MapPin}
      task="T-0302"
      planned={[
        "Create and edit stations with a unique short code.",
        "Bangla and English names plus city for search and display.",
        "Soft-disable a station instead of deleting a referenced one.",
        "Validation errors shown inline without losing form state.",
      ]}
    />
  )
}
