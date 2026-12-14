import type { Metadata } from "next"
import { Ticket } from "lucide-react"

import { ComingSoon } from "@/components/dashboard/coming-soon"
import { requireDashboardRole } from "@/lib/dashboard-guard"

export const metadata: Metadata = {
  title: "My bookings · RailBondhu",
  robots: { index: false, follow: false },
}

export default async function MyBookingsPage() {
  await requireDashboardRole(["passenger"], "/dashboard/bookings")

  return (
    <ComingSoon
      eyebrow="Travelling"
      title="My bookings"
      description="Your PNR, journey details and tickets will live here, scoped to the account that made the booking."
      icon={Ticket}
      task="T-0504 · T-0702"
      planned={[
        "List confirmed, pending and cancelled bookings with PNR and journey date.",
        "Open a booking to see passengers, seats and payment state.",
        "Download the PNR ticket PDF once payment is confirmed.",
        "Cancel inside the 24-hour policy window and track the refund.",
      ]}
    />
  )
}
