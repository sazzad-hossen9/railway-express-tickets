import type { Metadata } from "next"
import { Undo2 } from "lucide-react"

import { ComingSoon } from "@/components/dashboard/coming-soon"
import { requireDashboardRole } from "@/lib/dashboard-guard"

export const metadata: Metadata = {
  title: "Refunds · RailBondhu",
  robots: { index: false, follow: false },
}

export default async function AdminRefundsPage() {
  await requireDashboardRole(["admin"], "/dashboard/admin/refunds")

  return (
    <ComingSoon
      eyebrow="Operations · Admin"
      title="Refunds"
      description="Every refund will be issued server-side against the original payment, with an idempotency key and an audit trail."
      icon={Undo2}
      task="T-0802"
      planned={[
        "Refund queue with policy eligibility and refund-fee breakdown.",
        "Idempotent refund submission so a retry cannot pay twice.",
        "Gateway status tracking: requested, processing, refunded, failed.",
        "Actor, reason and before/after state on every refund event.",
      ]}
    />
  )
}
