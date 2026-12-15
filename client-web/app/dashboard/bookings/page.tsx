import type { Metadata } from "next"

import { BookingsList } from "@/components/booking/bookings-list"
import { requireDashboardRole } from "@/lib/dashboard-guard"

export const metadata: Metadata = {
  title: "My bookings · RailBondhu",
  robots: { index: false, follow: false },
}

/**
 * The dashboard's passenger bookings screen reuses the public `/bookings` list so
 * there is one implementation of the API call, filters and hold refresh logic.
 */
export default async function MyBookingsPage() {
  await requireDashboardRole(["passenger"], "/dashboard/bookings")

  return <BookingsList />
}
