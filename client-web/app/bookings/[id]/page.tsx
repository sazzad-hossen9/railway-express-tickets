import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { BookingDetailView } from "@/components/booking/booking-detail"
import { SiteHeader } from "@/components/site/site-header"
import { SiteSlimFooter } from "@/components/site/site-slim-footer"
import { loadProfile } from "@/lib/profile"

export const metadata: Metadata = {
  title: "Booking · RailBondhu",
  description: "Your RailBondhu booking, seats and hold status.",
  robots: { index: false, follow: false },
}

interface BookingDetailPageProps {
  params: Promise<{ id: string }>
  searchParams: Promise<{ created?: string | string[] }>
}

function isCreated(value: string | string[] | undefined): boolean {
  const raw = Array.isArray(value) ? value[0] : value
  return raw === "1"
}

/**
 * Booking detail. A malformed id renders the component's not-found state instead of
 * querying the API, and ownership is decided by the API with the forwarded cookie.
 */
export default async function BookingDetailPage({
  params,
  searchParams,
}: BookingDetailPageProps) {
  const user = await loadProfile()
  const { id } = await params
  const query = await searchParams

  if (!user) {
    redirect(`/sign-in?next=${encodeURIComponent(`/bookings/${id}`)}`)
  }

  return (
    <>
      <SiteHeader />
      <main className="min-h-[60vh] bg-surface/60">
        <BookingDetailView bookingId={id} justCreated={isCreated(query.created)} />
      </main>
      <SiteSlimFooter />
    </>
  )
}
