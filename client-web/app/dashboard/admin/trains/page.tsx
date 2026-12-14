import type { Metadata } from "next"
import { TrainFront } from "lucide-react"

import { ComingSoon } from "@/components/dashboard/coming-soon"

export const metadata: Metadata = {
  title: "Trains · RailBondhu",
  robots: { index: false, follow: false },
}

export default function AdminTrainsPage() {
  return (
    <ComingSoon
      eyebrow="Catalogue · Admin"
      title="Trains"
      description="A train is the physical consist that runs a schedule: a code, a name, coaches and the seats generated from each coach layout."
      icon={TrainFront}
      task="T-0303"
      planned={[
        "Create and edit trains with a unique code.",
        "Add coaches by class and generate seats idempotently.",
        "Seat count always matches the generated seats.",
        "Soft-disable a train while future bookings exist would be blocked.",
      ]}
    />
  )
}
