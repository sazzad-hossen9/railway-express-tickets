import type { Metadata } from "next"
import { Banknote } from "lucide-react"

import { ComingSoon } from "@/components/dashboard/coming-soon"
import { requireDashboardRole } from "@/lib/dashboard-guard"

export const metadata: Metadata = {
  title: "Fares · RailBondhu",
  robots: { index: false, follow: false },
}

export default async function AdminFaresPage() {
  await requireDashboardRole(["admin"], "/dashboard/admin/fares")

  return (
    <ComingSoon
      eyebrow="Catalogue · Admin"
      title="Fares"
      description="One fare row per route segment and class, stored as integer poisha. A missing row blocks publication."
      icon={Banknote}
      task="T-0304"
      planned={[
        "Edit segment and class fares with poisha precision.",
        "Enforce the gateway minimum of 1,000 poisha.",
        "Show every missing fare that blocks trip publication.",
        "Editing a fare never changes an existing booking snapshot.",
      ]}
    />
  )
}
