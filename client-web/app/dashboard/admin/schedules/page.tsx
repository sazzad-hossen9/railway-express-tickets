import type { Metadata } from "next"
import { CalendarClock } from "lucide-react"

import { ComingSoon } from "@/components/dashboard/coming-soon"
import { requireDashboardRole } from "@/lib/dashboard-guard"

export const metadata: Metadata = {
  title: "Schedules · RailBondhu",
  robots: { index: false, follow: false },
}

export default async function AdminSchedulesPage() {
  await requireDashboardRole(["admin"], "/dashboard/admin/schedules")

  return (
    <ComingSoon
      eyebrow="Catalogue · Admin"
      title="Schedules"
      description="A schedule binds a route and a train to a departure time, operating days and a validity window. Trips are generated from it."
      icon={CalendarClock}
      task="T-0401"
      planned={[
        "Create and edit schedules with operating-day selection.",
        "Validity window checked against the trip horizon.",
        "Generate dated trips idempotently for a date range.",
        "Publishing blocked while a required fare is missing.",
      ]}
    />
  )
}
