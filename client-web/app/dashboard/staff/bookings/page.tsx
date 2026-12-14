import type { Metadata } from "next"
import { ScanLine } from "lucide-react"

import { ComingSoon } from "@/components/dashboard/coming-soon"
import { requireDashboardRole } from "@/lib/dashboard-guard"

export const metadata: Metadata = {
  title: "Counter sales · RailBondhu",
  robots: { index: false, follow: false },
}

export default async function CounterSalesPage() {
  await requireDashboardRole(["admin", "counter_staff"], "/dashboard/staff/bookings")

  return (
    <ComingSoon
      eyebrow="Operations · Staff"
      title="Counter sales"
      description="The staff view for finding a booking, checking a passenger in and reprinting a ticket. Read and verify only — no refund rights."
      icon={ScanLine}
      task="T-0207 · T-0805"
      planned={[
        "Look up a booking by PNR or phone number.",
        "Verify the ticket token without exposing it in logs.",
        "Reprint a confirmed ticket for the passenger.",
        "Counter activity recorded against the staff account.",
      ]}
    />
  )
}
