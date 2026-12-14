import type { Metadata } from "next"
import { ClipboardList } from "lucide-react"

import { ComingSoon } from "@/components/dashboard/coming-soon"

export const metadata: Metadata = {
  title: "All bookings · RailBondhu",
  robots: { index: false, follow: false },
}

export default function AdminBookingsPage() {
  return (
    <ComingSoon
      eyebrow="Operations · Admin"
      title="All bookings"
      description="Search the whole booking ledger by PNR, email, phone or trip, and act on a booking without touching the database."
      icon={ClipboardList}
      task="T-0805"
      planned={[
        "Indexed search by PNR, email or phone, with trip and status filters.",
        "Full booking detail including payment, refunds and audit summary.",
        "Cancellation on operator discretion, with a recorded reason.",
        "Ticket reprint for counter and support staff.",
      ]}
    />
  )
}
