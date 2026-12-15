import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { BookingReview } from "@/components/booking/booking-review"
import { SiteHeader } from "@/components/site/site-header"
import { SiteSlimFooter } from "@/components/site/site-slim-footer"
import { loadProfile } from "@/lib/profile"

export const metadata: Metadata = {
  title: "Review booking · RailBondhu",
  description: "Check the journey, passengers and total before holding your seats.",
  robots: { index: false, follow: false },
}

/**
 * Review step. Like the passenger step, this is guarded server-side against the API
 * profile; the create call itself is authenticated by the API on its own.
 */
export default async function BookingReviewPage() {
  const user = await loadProfile()
  if (!user) redirect("/sign-in?next=/bookings/new/review")

  return (
    <>
      <SiteHeader />
      <main className="min-h-[60vh] bg-surface/60">
        <BookingReview />
      </main>
      <SiteSlimFooter />
    </>
  )
}
