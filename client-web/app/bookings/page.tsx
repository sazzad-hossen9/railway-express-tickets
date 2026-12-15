import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { BookingsList } from "@/components/booking/bookings-list"
import { SiteHeader } from "@/components/site/site-header"
import { SiteSlimFooter } from "@/components/site/site-slim-footer"
import { loadProfile } from "@/lib/profile"

export const metadata: Metadata = {
  title: "My bookings · RailBondhu",
  description: "Your pending holds, confirmed journeys and released bookings.",
  robots: { index: false, follow: false },
}

/**
 * Passenger booking index. The guard is a real API profile read; the list component
 * still treats a 401 from `/api/v1/bookings` as a sign-in redirect, because a session
 * can expire between the server render and the fetch.
 */
export default async function BookingsPage() {
  const user = await loadProfile()
  if (!user) redirect("/sign-in?next=/bookings")

  return (
    <>
      <SiteHeader />
      <main className="min-h-[60vh] bg-surface/60 px-4 py-8 sm:px-6 lg:py-12">
        <BookingsList />
      </main>
      <SiteSlimFooter />
    </>
  )
}
