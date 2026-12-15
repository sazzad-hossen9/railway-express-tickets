import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { PassengerDetails } from "@/components/booking/passenger-details"
import { SiteHeader } from "@/components/site/site-header"
import { SiteSlimFooter } from "@/components/site/site-slim-footer"
import { loadProfile } from "@/lib/profile"

export const metadata: Metadata = {
  title: "Passenger details · RailBondhu",
  description: "Add passenger names and a contact for your RailBondhu booking.",
  robots: { index: false, follow: false },
}

/**
 * Passenger step of the booking flow. Authentication is enforced here with the API
 * profile read because the seats must belong to an account before payment exists;
 * `proxy.ts` alone is only an optimistic cookie check.
 */
export default async function PassengerDetailsPage() {
  const user = await loadProfile()
  if (!user) redirect("/sign-in?next=/bookings/new")

  return (
    <>
      <SiteHeader />
      <main className="min-h-[60vh] bg-surface/60">
        <PassengerDetails />
      </main>
      <SiteSlimFooter />
    </>
  )
}
