import type { Metadata } from "next"
import { CalendarDays } from "lucide-react"

import { ComingSoon } from "@/components/dashboard/coming-soon"
import { requireDashboardRole } from "@/lib/dashboard-guard"

export const metadata: Metadata = {
  title: "Trips · RailBondhu",
  robots: { index: false, follow: false },
}

export default async function AdminTripsPage() {
  await requireDashboardRole(["admin"], "/dashboard/admin/trips")

  return (
    <ComingSoon
      eyebrow="Catalogue · Admin"
      title="Trips"
      description="Dated departures materialised from schedules. Trips are read-only here: they are generated or cancelled, never created by hand."
      icon={CalendarDays}
      task="T-0401"
      planned={[
        "Browse trips by date, route, train and status.",
        "Generate trips for a schedule over a date range.",
        "Cancel a trip and see how many bookings are affected.",
        "Track cancellation progress through audit events.",
      ]}
    />
  )
}
