import type { Metadata } from "next"
import { CreditCard } from "lucide-react"

import { ComingSoon } from "@/components/dashboard/coming-soon"
import { requireDashboardRole } from "@/lib/dashboard-guard"

export const metadata: Metadata = {
  title: "Payment exceptions · RailBondhu",
  robots: { index: false, follow: false },
}

export default async function AdminPaymentsPage() {
  await requireDashboardRole(["admin"], "/dashboard/admin/payments")

  return (
    <ComingSoon
      eyebrow="Operations · Admin"
      title="Payment exceptions"
      description="Bookings whose payment could not be settled automatically: the gateway said one thing, the callback said another, or nothing arrived."
      icon={CreditCard}
      task="T-0605 · T-0606"
      planned={[
        "List bookings in PAYMENT_EXCEPTION with amount and age.",
        "Reconcile one payment against SSLCommerz validation.",
        "Separate gateway failures from tampered or mismatched callbacks.",
        "Link each exception to its booking and audit events.",
      ]}
    />
  )
}
