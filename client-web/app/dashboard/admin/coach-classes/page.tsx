import type { Metadata } from "next"
import { Armchair } from "lucide-react"

import { ComingSoon } from "@/components/dashboard/coming-soon"
import { requireDashboardRole } from "@/lib/dashboard-guard"

export const metadata: Metadata = {
  title: "Coach classes · RailBondhu",
  robots: { index: false, follow: false },
}

export default async function AdminCoachClassesPage() {
  await requireDashboardRole(["admin"], "/dashboard/admin/coach-classes")

  return (
    <ComingSoon
      eyebrow="Catalogue · Admin"
      title="Coach classes"
      description="The travel classes sold on this railway — the codes that fares and seat maps are keyed by."
      icon={Armchair}
      task="T-0303"
      planned={[
        "Create and edit class codes, names and display order.",
        "Control which classes appear in search and seat selection.",
        "Prevent deleting a class that a coach or fare still references.",
        "Consistent ordering across search, fares and seat maps.",
      ]}
    />
  )
}
