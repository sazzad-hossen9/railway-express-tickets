import type { Metadata } from "next"
import Link from "next/link"
import { ArrowLeft, TriangleAlert } from "lucide-react"

import { TripDetails } from "@/components/booking/trip-details"
import { SiteHeader } from "@/components/site/site-header"
import { SiteSlimFooter } from "@/components/site/site-slim-footer"
import {
  defaultBookingDate,
  getTripForTrain,
  TripApiError,
  type Trip,
} from "@/lib/trips"

export const metadata: Metadata = {
  title: "Choose seats · RailBondhu",
  description:
    "Pick a travel date, class and seat for your RailBondhu journey, then continue to passenger details.",
}

interface TrainPageProps {
  params: Promise<{ id: string }>
  searchParams: Promise<{ date?: string | string[] }>
}

const OBJECT_ID = /^[0-9a-fA-F]{24}$/
const SERVICE_DATE = /^\d{4}-\d{2}-\d{2}$/

function resolveDate(value: string | string[] | undefined, fallback: string): string {
  const raw = Array.isArray(value) ? value[0] : value
  if (!raw || !SERVICE_DATE.test(raw)) return fallback
  return raw
}

/**
 * Public seat-selection screen. Guests can browse dates, classes and the live seat
 * map; the authenticated step starts only when they continue to passenger details.
 * The date is validated by the API against the Dhaka booking horizon, so anything
 * odd in the URL simply comes back as a readable error state.
 */
export default async function TrainBookingPage({ params, searchParams }: TrainPageProps) {
  const { id } = await params
  const query = await searchParams
  const serviceDate = resolveDate(query.date, defaultBookingDate())

  let trip: Trip | null = null
  let errorMessage: string | null = null

  if (!OBJECT_ID.test(id)) {
    errorMessage = "This train link isn't valid. Search again to pick a train."
  } else {
    try {
      trip = await getTripForTrain(id, serviceDate)
    } catch (error) {
      errorMessage =
        error instanceof TripApiError
          ? error.message
          : "We couldn't load this train right now. Try again in a moment."
    }
  }

  return (
    <>
      <SiteHeader activeHref="/search" />
      <main className="min-h-[60vh] bg-surface/60">
        {trip ? (
          <>
            <h1 className="sr-only">{trip.train.name} · choose seats</h1>
            <TripDetails trainId={id} initialDate={serviceDate} initialTrip={trip} />
          </>
        ) : (
          <div className="mx-auto w-full max-w-[720px] px-4 py-16 sm:px-6 lg:py-24">
            <div className="rounded-[14px] border border-line bg-white px-6 py-10 text-center">
              <TriangleAlert className="mx-auto size-6 text-destructive" aria-hidden />
              <h1 className="mt-3 text-[20px] font-medium text-ink">
                We couldn&apos;t open this train
              </h1>
              <p className="mx-auto mt-2 max-w-[420px] text-[14px] leading-relaxed text-ink-muted">
                {errorMessage}
              </p>
              <Link
                href="/search"
                className="mt-5 inline-flex h-10 items-center gap-2 rounded-[10px] bg-brand px-4 text-[14px] font-medium text-white transition-colors hover:bg-brand-dark"
              >
                <ArrowLeft className="size-4" aria-hidden />
                Back to search
              </Link>
            </div>
          </div>
        )}
      </main>
      <SiteSlimFooter />
    </>
  )
}
