"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import { ArrowRight, RefreshCw, Ticket, TriangleAlert } from "lucide-react"

import {
  BOOKING_STATUS_LABEL,
  BOOKING_STATUS_TONE,
  BookingApiError,
  listBookings,
  type BookingStatus,
  type BookingStatusTone,
  type BookingSummary,
} from "@/lib/bookings"
import {
  formatBdt,
  formatClock,
  formatServiceDate,
  formatStationName,
  formatTripDateTime,
} from "@/lib/trips"
import { cn } from "@/lib/utils"

type FilterId = "ALL" | "PENDING" | "CONFIRMED" | "CLOSED"

const FILTERS: { id: FilterId; label: string; statuses?: BookingStatus[] }[] = [
  { id: "ALL", label: "All" },
  { id: "PENDING", label: "Payment pending", statuses: ["PENDING_PAYMENT"] },
  { id: "CONFIRMED", label: "Confirmed", statuses: ["CONFIRMED"] },
  {
    id: "CLOSED",
    label: "Closed",
    statuses: ["PAYMENT_EXCEPTION", "EXPIRED", "CANCELLED", "REFUNDED"],
  },
]

const TONE_CLASS: Record<BookingStatusTone, string> = {
  pending: "border-gold/50 bg-[#fdf8ec] text-[#7a5a17]",
  positive: "border-brand-line bg-brand-tint text-brand-deep",
  warning: "border-destructive/30 bg-[#fdf1f1] text-destructive",
  muted: "border-line bg-surface text-ink-muted",
}

function statusBadgeClass(status: BookingStatus): string {
  return TONE_CLASS[BOOKING_STATUS_TONE[status]]
}

function seatSummary(booking: BookingSummary): string {
  const labels = booking.seats.map((seat) => seat.label)
  if (labels.length === 0) return "—"
  if (labels.length <= 3) return labels.join(", ")
  return `${labels.slice(0, 3).join(", ")} +${labels.length - 3}`
}

function BookingCard({ booking }: Readonly<{ booking: BookingSummary }>) {
  const pending = booking.status === "PENDING_PAYMENT"

  return (
    <li>
      <article className="rounded-[14px] border border-line bg-white transition-colors hover:border-line-strong">
        <div className="flex flex-wrap items-start justify-between gap-2.5 px-4 pt-4 pb-3 sm:px-5">
          <div className="min-w-0">
            <p className="font-mono text-[13px] font-medium tracking-[0.04em] text-ink">
              {booking.pnr}
            </p>
            <p className="mt-0.5 text-[12px] text-ink-muted">
              {formatServiceDate(booking.trip.serviceDate)} · {booking.className}
            </p>
          </div>
          <span
            className={cn(
              "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
              statusBadgeClass(booking.status),
            )}
          >
            {BOOKING_STATUS_LABEL[booking.status]}
          </span>
        </div>

        <div className="px-4 pb-3.5 sm:px-5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
            <span className="font-medium text-ink">
              {formatStationName(booking.trip.fromName)}
            </span>
            <span aria-hidden className="text-ink-subtle">
              →
            </span>
            <span className="font-medium text-ink">
              {formatStationName(booking.trip.toName)}
            </span>
            <span className="text-[12px] text-ink-muted">
              {formatClock(booking.trip.departureAt)}–{formatClock(booking.trip.arrivalAt)}
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-muted">
            <span>
              {booking.trip.trainName}{" "}
              <span className="font-mono text-[11px]">#{booking.trip.trainCode}</span>
            </span>
            <span aria-hidden>·</span>
            <span>
              {booking.seatCount} {booking.seatCount === 1 ? "seat" : "seats"}:{" "}
              {seatSummary(booking)}
            </span>
          </div>

          {pending && (
            <p className="mt-2 rounded-[8px] bg-[#fdf8ec] px-2.5 py-1.5 text-[11px] leading-relaxed text-[#7a5a17]">
              Seats are held until {formatTripDateTime(booking.expiresAt)}. No payment has
              been taken in this build.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 sm:px-5">
          <div>
            <p className="text-[11px] text-ink-muted">Total</p>
            <p className="text-[15px] font-medium text-ink">
              {formatBdt(booking.totalAmountPoisha)}
            </p>
          </div>
          <Link
            href={`/bookings/${booking.id}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-line-strong px-3 text-[13px] font-medium text-ink transition-colors hover:bg-surface"
          >
            View booking
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </article>
    </li>
  )
}

/**
 * Passenger booking list. Every row is fetched with the session cookie; the API only
 * returns bookings owned by the caller, so this page never filters ownership itself.
 * When a hold expires the list refreshes itself so the released status appears without
 * a manual reload.
 */
export function BookingsList() {
  const router = useRouter()
  const [filter, setFilter] = useState<FilterId>("ALL")
  const [items, setItems] = useState<BookingSummary[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading")
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [reload, setReload] = useState(0)

  const statuses = useMemo(
    () => FILTERS.find((item) => item.id === filter)?.statuses,
    [filter],
  )

  useEffect(() => {
    const controller = new AbortController()

    async function load() {
      setStatus("loading")
      setErrorMessage(null)

      try {
        const result = await listBookings({ statuses, limit: 50 }, controller.signal)
        if (controller.signal.aborted) return

        setItems(result.items)
        setHasMore(result.hasMore)
        setStatus("ready")
      } catch (caught) {
        if (controller.signal.aborted) return

        if (caught instanceof BookingApiError && caught.status === 401) {
          router.replace(`/sign-in?next=${encodeURIComponent("/bookings")}`)
          return
        }

        setErrorMessage(
          caught instanceof Error
            ? caught.message
            : "We couldn't load your bookings. Try again.",
        )
        setStatus("error")
      }
    }

    void load()
    return () => controller.abort()
  }, [statuses, reload, router])

  // The API releases seats lazily, so refreshing just after the nearest hold ends is
  // what turns a pending booking into its expired state on screen.
  useEffect(() => {
    const now = Date.now()
    const upcoming = items
      .filter((item) => item.status === "PENDING_PAYMENT")
      .map((item) => new Date(item.expiresAt).getTime())
      .filter((time) => Number.isFinite(time) && time > now)

    if (upcoming.length === 0) return

    const delay = Math.min(...upcoming) - now + 1500
    const timer = window.setTimeout(() => setReload((value) => value + 1), Math.max(1500, delay))
    return () => window.clearTimeout(timer)
  }, [items])

  return (
    <div className="mx-auto w-full max-w-[960px]">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium tracking-[0.12em] text-brand uppercase">
            Travelling
          </p>
          <h1 className="mt-1.5 text-[26px] leading-tight font-medium tracking-[-0.02em] text-ink sm:text-[30px]">
            My bookings
          </h1>
          <p className="mt-1.5 max-w-[520px] text-[13px] leading-relaxed text-ink-muted sm:text-[14px]">
            Pending holds, confirmed journeys and released bookings for your account.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setReload((value) => value + 1)}
            disabled={status === "loading"}
            className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-line-strong px-3 text-[13px] font-medium text-ink transition-colors hover:bg-white disabled:opacity-60"
          >
            <RefreshCw
              className={cn("size-3.5", status === "loading" && "animate-spin motion-reduce:animate-none")}
              aria-hidden
            />
            Refresh
          </button>
          <Link
            href="/search"
            className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-brand px-3.5 text-[13px] font-medium text-white transition-colors hover:bg-brand-dark"
          >
            New booking
          </Link>
        </div>
      </header>

      <div
        role="group"
        aria-label="Filter bookings"
        className="mt-5 flex flex-wrap items-center gap-1.5"
      >
        {FILTERS.map((item) => {
          const active = item.id === filter
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(item.id)}
              className={cn(
                "inline-flex h-8 items-center rounded-full border px-3 text-[12px] font-medium transition-colors",
                active
                  ? "border-brand bg-brand-tint text-brand-deep"
                  : "border-line bg-white text-ink-muted hover:border-line-strong hover:text-ink",
              )}
            >
              {item.label}
            </button>
          )
        })}
      </div>

      <div className="mt-4">
        {status === "loading" && (
          <ul className="space-y-3" aria-hidden>
            {[0, 1, 2].map((index) => (
              <li
                key={index}
                className="h-[150px] animate-pulse rounded-[14px] border border-line bg-white motion-reduce:animate-none"
              />
            ))}
          </ul>
        )}

        {status === "error" && (
          <div className="rounded-[14px] border border-line bg-white px-5 py-9 text-center">
            <TriangleAlert className="mx-auto size-6 text-destructive" aria-hidden />
            <p className="mt-3 text-[15px] font-medium text-ink">
              We couldn&apos;t load your bookings
            </p>
            <p className="mx-auto mt-1 max-w-[420px] text-[13px] text-ink-muted">
              {errorMessage}
            </p>
            <button
              type="button"
              onClick={() => setReload((value) => value + 1)}
              className="mt-4 inline-flex h-9 items-center gap-2 rounded-[8px] border border-line-strong px-4 text-[13px] font-medium text-ink transition-colors hover:bg-surface"
            >
              <RefreshCw className="size-3.5" aria-hidden />
              Try again
            </button>
          </div>
        )}

        {status === "ready" && items.length === 0 && (
          <div className="rounded-[14px] border border-line bg-white px-5 py-10 text-center">
            <Ticket className="mx-auto size-6 text-brand" aria-hidden />
            <p className="mt-3 text-[15px] font-medium text-ink">
              {filter === "ALL" ? "No bookings yet" : "No bookings in this filter"}
            </p>
            <p className="mx-auto mt-1 max-w-[400px] text-[13px] leading-relaxed text-ink-muted">
              {filter === "ALL"
                ? "Pick a train, choose a class and hold your seats in under a minute."
                : "Try another filter, or start a new booking."}
            </p>
            <Link
              href="/search"
              className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-brand px-4 text-[13px] font-medium text-white transition-colors hover:bg-brand-dark"
            >
              Search trains
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        )}

        {status === "ready" && items.length > 0 && (
          <>
            <ul className="space-y-3">
              {items.map((booking) => (
                <BookingCard key={booking.id} booking={booking} />
              ))}
            </ul>
            {hasMore && (
              <p className="mt-3 text-center text-[12px] text-ink-muted">
                Showing your 50 most recent bookings.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  )
}
