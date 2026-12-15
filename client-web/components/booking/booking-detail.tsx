"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import {
  AlertCircle,
  ArrowLeft,
  Armchair,
  CalendarDays,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Loader2,
  RefreshCw,
  Search,
  Ticket,
  TriangleAlert,
  Users,
  XCircle,
} from "lucide-react"

import { BookingStepper } from "@/components/booking/booking-stepper"
import {
  BOOKING_STATUS_LABEL,
  BOOKING_STATUS_TONE,
  BookingApiError,
  GENDER_LABEL,
  cancelBooking,
  getBooking,
  type BookingDetail,
  type BookingStatus,
  type BookingStatusTone,
} from "@/lib/bookings"
import { formatDurationMinutes } from "@/lib/duration"
import {
  arrivalDayOffset,
  formatBdt,
  formatClock,
  formatServiceDate,
  formatStationName,
  formatTripDateTime,
} from "@/lib/trips"
import { cn } from "@/lib/utils"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

const TONE_CLASS: Record<BookingStatusTone, string> = {
  pending: "border-gold/50 bg-[#fdf8ec] text-[#7a5a17]",
  positive: "border-brand-line bg-brand-tint text-brand-deep",
  warning: "border-destructive/30 bg-[#fdf1f1] text-destructive",
  muted: "border-line bg-surface text-ink-muted",
}

function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60

  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60)
    return `${hours}h ${minutes % 60}m`
  }

  return `${minutes}:${String(seconds).padStart(2, "0")}`
}

function statusNotice(
  status: BookingStatus,
): { title: string; message: string; tone: "positive" | "warning" | "muted" } | null {
  switch (status) {
    case "CONFIRMED":
      return {
        title: "Payment confirmed",
        message: "Your ticket is ready to show at the station using this PNR.",
        tone: "positive",
      }
    case "PAYMENT_EXCEPTION":
      return {
        title: "We're checking this payment",
        message: "Support will confirm the booking once the gateway report is reconciled.",
        tone: "warning",
      }
    case "EXPIRED":
      return {
        title: "This booking expired",
        message: "The hold ended before payment and the seats were released.",
        tone: "muted",
      }
    case "CANCELLED":
      return {
        title: "This booking was cancelled",
        message: "You cancelled it and the seats went back on sale immediately.",
        tone: "muted",
      }
    case "REFUNDED":
      return {
        title: "This booking was refunded",
        message: "The seats were released and the refund is tracked by the operator.",
        tone: "muted",
      }
    default:
      return null
  }
}

const NOTICE_CLASS: Record<"positive" | "warning" | "muted", string> = {
  positive: "border-brand-line bg-brand-tint text-brand-deep",
  warning: "border-destructive/30 bg-[#fdf1f1] text-destructive",
  muted: "border-line bg-surface text-ink-muted",
}

/**
 * Booking detail with a live hold countdown. Payment is deliberately not connected in
 * this build, so a pending booking can only be cancelled or allowed to expire; the
 * copy says so instead of implying a charge happened.
 */
export function BookingDetailView({
  bookingId,
  justCreated,
}: Readonly<{ bookingId: string; justCreated: boolean }>) {
  const router = useRouter()
  const [booking, setBooking] = useState<BookingDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<{ kind: "not_found" | "generic"; message: string } | null>(
    null,
  )
  const [reload, setReload] = useState(0)
  const [now, setNow] = useState(0)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const expiredRefreshRef = useRef<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()

    async function load() {
      if (!/^[0-9a-fA-F]{24}$/.test(bookingId)) {
        setBooking(null)
        setLoading(false)
        setError({
          kind: "not_found",
          message: "This booking doesn't exist, or it belongs to another account.",
        })
        return
      }

      setLoading(true)
      setError(null)

      try {
        const data = await getBooking(bookingId, controller.signal)
        if (controller.signal.aborted) return

        setBooking(data)
        setNow(Date.now())
      } catch (caught) {
        if (controller.signal.aborted) return

        if (caught instanceof BookingApiError && caught.status === 401) {
          router.replace(`/sign-in?next=${encodeURIComponent(`/bookings/${bookingId}`)}`)
          return
        }

        if (caught instanceof BookingApiError && caught.status === 404) {
          setBooking(null)
          setError({
            kind: "not_found",
            message: "This booking doesn't exist, or it belongs to another account.",
          })
          return
        }

        setError({
          kind: "generic",
          message:
            caught instanceof Error
              ? caught.message
              : "We couldn't load this booking. Try again.",
        })
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    void load()
    return () => controller.abort()
  }, [bookingId, reload, router])

  useEffect(() => {
    if (!booking || booking.status !== "PENDING_PAYMENT") return

    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [booking])

  const remainingMs =
    booking && booking.status === "PENDING_PAYMENT" && now > 0
      ? Math.max(0, new Date(booking.expiresAt).getTime() - now)
      : null

  // One automatic refresh when the client clock passes the hold, so the API can mark
  // it expired and release the seats. A second pass never loops if the server clock is
  // behind; the user gets an explicit refresh button instead.
  useEffect(() => {
    if (!booking || booking.status !== "PENDING_PAYMENT" || remainingMs === null) return
    if (remainingMs > 0) return

    const key = `${booking.id}:${booking.expiresAt}`
    if (expiredRefreshRef.current === key) return

    expiredRefreshRef.current = key
    const timer = window.setTimeout(() => setReload((value) => value + 1), 800)
    return () => window.clearTimeout(timer)
  }, [booking, remainingMs])

  const onCopyPnr = async () => {
    if (!booking) return
    try {
      await navigator.clipboard.writeText(booking.pnr)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard permission can be denied; the PNR is still readable on screen.
    }
  }

  const onCancel = async () => {
    if (!booking || cancelling) return

    setCancelling(true)
    setCancelError(null)

    try {
      const updated = await cancelBooking(booking.id)
      setBooking(updated)
      setNow(Date.now())
      setCancelOpen(false)
    } catch (caught) {
      if (caught instanceof BookingApiError && caught.status === 401) {
        router.push(`/sign-in?next=${encodeURIComponent(`/bookings/${booking.id}`)}`)
        return
      }

      setCancelError(
        caught instanceof Error
          ? caught.message
          : "We couldn't cancel this booking. Refresh and try again.",
      )
      setReload((value) => value + 1)
    } finally {
      setCancelling(false)
    }
  }

  if (loading && !booking) {
    return (
      <div className="min-h-[70vh] bg-surface/60 pb-16">
        <div className="mx-auto w-full max-w-[1240px] px-4 pt-6 sm:px-6 lg:pt-10">
          <div className="h-8 w-40 animate-pulse rounded bg-surface-2 motion-reduce:animate-none" />
          <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_336px]">
            <div className="h-80 animate-pulse rounded-[14px] border border-line bg-white motion-reduce:animate-none" />
            <div className="hidden h-64 animate-pulse rounded-[14px] border border-line bg-white motion-reduce:animate-none lg:block" />
          </div>
        </div>
      </div>
    )
  }

  if (!booking) {
    return (
      <div className="min-h-[70vh] bg-surface/60 px-4 py-16 sm:px-6">
        <div className="mx-auto w-full max-w-[720px] rounded-[14px] border border-line bg-white px-6 py-10 text-center">
          <TriangleAlert className="mx-auto size-6 text-destructive" aria-hidden />
          <h1 className="mt-3 text-[20px] font-medium text-ink">
            {error?.kind === "not_found" ? "Booking not found" : "We couldn't load this booking"}
          </h1>
          <p className="mx-auto mt-2 max-w-[440px] text-[14px] leading-relaxed text-ink-muted">
            {error?.message ?? "Try again from your booking list."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link
              href="/bookings"
              className="inline-flex h-10 items-center rounded-[10px] bg-brand px-4 text-[14px] font-medium text-white transition-colors hover:bg-brand-dark"
            >
              My bookings
            </Link>
            {error?.kind !== "not_found" && (
              <button
                type="button"
                onClick={() => setReload((value) => value + 1)}
                className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-line-strong px-4 text-[14px] font-medium text-ink transition-colors hover:bg-surface"
              >
                <RefreshCw className="size-4" aria-hidden />
                Try again
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }

  const pending = booking.status === "PENDING_PAYMENT"
  const notice = statusNotice(booking.status)
  const seatHref = `/search?from=${encodeURIComponent(booking.trip.fromName)}&to=${encodeURIComponent(booking.trip.toName)}`
  const createdBanner = justCreated && pending

  return (
    <div className="min-h-[70vh] bg-surface/60 pb-16">
      {pending && <BookingStepper current={3} />}
      {booking.status === "CONFIRMED" && <BookingStepper current={4} />}

      <div className="mx-auto w-full max-w-[1240px] px-4 pt-5 sm:px-6 lg:pt-8">
        <Link
          href="/bookings"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-brand transition-colors hover:text-brand-dark"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          Back to my bookings
        </Link>

        {createdBanner && (
          <div className="mt-4 rounded-[12px] border border-brand-line bg-brand-tint px-4 py-3.5">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
              <div>
                <p className="text-[13px] font-medium text-brand-deep">
                  Booking created — your seats are held
                </p>
                <p className="mt-0.5 text-[12px] leading-relaxed text-brand-deep/80">
                  PNR {booking.pnr} is reserved until {formatTripDateTime(booking.expiresAt)}.
                  No payment was taken; payment is not connected in this build.
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_336px] lg:items-start">
          <div className="min-w-0 space-y-4">
            <section className="rounded-[14px] border border-line bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="text-[22px] leading-tight font-medium tracking-[-0.01em] text-ink sm:text-[26px]">
                    {booking.trip.trainName}
                  </h1>
                  <p className="mt-0.5 font-mono text-[12px] font-medium text-ink-muted">
                    #{booking.trip.trainCode}
                  </p>
                </div>
                <span
                  className={cn(
                    "inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-medium",
                    TONE_CLASS[BOOKING_STATUS_TONE[booking.status]],
                  )}
                >
                  {BOOKING_STATUS_LABEL[booking.status]}
                </span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-[10px] border border-line bg-surface/60 px-3 py-2.5">
                  <p className="text-[10px] font-medium tracking-[0.08em] text-ink-muted uppercase">
                    PNR
                  </p>
                  <div className="mt-0.5 flex items-center gap-2">
                    <p className="font-mono text-[16px] font-medium tracking-[0.06em] text-ink">
                      {booking.pnr}
                    </p>
                    <button
                      type="button"
                      onClick={onCopyPnr}
                      aria-label="Copy PNR"
                      className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-line bg-white px-1.5 text-[11px] font-medium text-ink-muted transition-colors hover:text-ink"
                    >
                      {copied ? (
                        <Check className="size-3" aria-hidden />
                      ) : (
                        <Copy className="size-3" aria-hidden />
                      )}
                      {copied ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
                <div className="rounded-[10px] border border-line bg-surface/60 px-3 py-2.5">
                  <p className="text-[10px] font-medium tracking-[0.08em] text-ink-muted uppercase">
                    Booked on
                  </p>
                  <p className="mt-0.5 text-[13px] font-medium text-ink">
                    {formatTripDateTime(booking.createdAt)}
                  </p>
                </div>
              </div>
            </section>

            <section
              aria-labelledby="journey-heading"
              className="rounded-[14px] border border-line bg-white p-4 sm:p-5"
            >
              <div className="flex items-center gap-2">
                <CalendarDays className="size-4 text-brand" aria-hidden />
                <h2 id="journey-heading" className="text-[15px] font-medium text-ink">
                  Journey
                </h2>
              </div>

              <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 rounded-[10px] bg-surface/70 px-3 py-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-medium tracking-[0.08em] text-ink-muted uppercase">
                    From
                  </p>
                  <p className="mt-0.5 truncate text-[16px] font-medium text-ink">
                    {formatStationName(booking.trip.fromName)}
                  </p>
                  <p className="mt-0.5 text-[12px] text-ink-muted">
                    {formatClock(booking.trip.departureAt)}
                  </p>
                </div>
                <div className="flex min-w-[72px] flex-col items-center text-center">
                  <span className="text-[12px] font-medium text-ink-muted">
                    {formatDurationMinutes(booking.trip.durationMinutes)}
                  </span>
                  <div aria-hidden className="mt-1 flex w-full min-w-[56px] items-center gap-1">
                    <span className="size-2 shrink-0 rounded-full border-2 border-brand-mid bg-white" />
                    <span className="h-px flex-1 bg-line-strong" />
                    <span className="size-2 shrink-0 rounded-full bg-brand" />
                  </div>
                </div>
                <div className="min-w-0 text-right">
                  <p className="text-[10px] font-medium tracking-[0.08em] text-ink-muted uppercase">
                    To
                  </p>
                  <p className="mt-0.5 truncate text-[16px] font-medium text-ink">
                    {formatStationName(booking.trip.toName)}
                  </p>
                  <p className="mt-0.5 text-[12px] text-ink-muted">
                    {formatClock(booking.trip.arrivalAt)}
                    {arrivalDayOffset(booking.trip.departureAt, booking.trip.arrivalAt) > 0
                      ? ` +${arrivalDayOffset(booking.trip.departureAt, booking.trip.arrivalAt)}`
                      : ""}
                  </p>
                </div>
              </div>

              <dl className="mt-3 grid gap-3 text-[13px] sm:grid-cols-3">
                <div>
                  <dt className="text-[11px] font-medium tracking-[0.06em] text-ink-muted uppercase">
                    Travel date
                  </dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {formatServiceDate(booking.trip.serviceDate)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium tracking-[0.06em] text-ink-muted uppercase">
                    Class
                  </dt>
                  <dd className="mt-0.5 font-medium text-ink">{booking.className}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium tracking-[0.06em] text-ink-muted uppercase">
                    Seats
                  </dt>
                  <dd className="mt-0.5 flex flex-wrap gap-1">
                    {booking.seats.map((seat) => (
                      <span
                        key={seat.seatId}
                        className="rounded-[5px] bg-brand-tint px-1.5 py-0.5 font-mono text-[11px] font-medium text-brand-deep"
                      >
                        {seat.label}
                      </span>
                    ))}
                  </dd>
                </div>
              </dl>

              <p className="mt-3 border-t border-line pt-3 text-[11px] leading-relaxed text-ink-muted">
                Departure times are provisional until operator schedules go live. Arrive at
                the station at least 30 minutes early.
              </p>
            </section>

            <section
              aria-labelledby="passengers-heading"
              className="rounded-[14px] border border-line bg-white p-4 sm:p-5"
            >
              <div className="flex items-center gap-2">
                <Users className="size-4 text-brand" aria-hidden />
                <h2 id="passengers-heading" className="text-[15px] font-medium text-ink">
                  Passengers
                </h2>
              </div>

              <ul className="mt-3 divide-y divide-line">
                {booking.passengers.map((passenger, index) => (
                  <li
                    key={`${passenger.seatLabel}-${index}`}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-ink">
                        {passenger.name}
                      </p>
                      <p className="mt-0.5 text-[12px] text-ink-muted">
                        {passenger.age} yrs · {GENDER_LABEL[passenger.gender]}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-[6px] bg-brand-tint px-2 py-1 font-mono text-[11px] font-medium text-brand-deep">
                        {passenger.seatLabel}
                      </span>
                      <span className="text-[12px] font-medium text-ink">
                        {formatBdt(passenger.farePoisha)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-[14px] border border-line bg-white p-4 sm:p-5">
              <h2 className="text-[15px] font-medium text-ink">Contact</h2>
              <p className="mt-2 text-[13px] text-ink">{booking.contact.email}</p>
              <p className="mt-0.5 text-[13px] text-ink-muted">{booking.contact.phone}</p>
            </section>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-[94px]">
            <div className="rounded-[14px] border border-line bg-white">
              <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
                <h2 className="text-[14px] font-medium text-ink">
                  {pending ? "Payment" : "Summary"}
                </h2>
                <span className="rounded-full bg-brand-tint px-2 py-0.5 text-[11px] font-medium text-brand-deep">
                  {booking.seatCount} {booking.seatCount === 1 ? "seat" : "seats"}
                </span>
              </div>

              <div className="space-y-3 px-4 py-4">
                <div className="space-y-1.5 text-[12px]">
                  <div className="flex justify-between gap-3">
                    <span className="text-ink-muted">
                      {booking.className} · {booking.seatCount} ×{" "}
                      {formatBdt(booking.passengers[0]?.farePoisha ?? 0)}
                    </span>
                    <span className="font-medium text-ink">
                      {formatBdt(booking.totalAmountPoisha)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
                    <span className="text-[13px] font-medium text-ink">Total</span>
                    <span className="text-[18px] font-medium tracking-[-0.01em] text-ink">
                      {formatBdt(booking.totalAmountPoisha)}
                    </span>
                  </div>
                </div>

                {pending && remainingMs !== null && remainingMs > 0 && (
                  <div className="rounded-[10px] border border-gold/40 bg-[#fdf8ec] px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <CreditCard className="size-4 shrink-0 text-[#8a6419]" aria-hidden />
                      <div className="min-w-0">
                        <p className="text-[12px] font-medium text-[#7a5a17]">
                          Seats held for {formatCountdown(remainingMs)}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-snug text-[#7a5a17]/80">
                          Until {formatTripDateTime(booking.expiresAt)}. After that the seats
                          are released automatically.
                        </p>
                      </div>
                    </div>
                    <div className="mt-2 h-1 overflow-hidden rounded-full bg-[#f0e2bf]">
                      <div
                        className="h-full rounded-full bg-gold transition-[width] duration-1000 ease-linear motion-reduce:transition-none"
                        style={{
                          width: `${Math.min(100, (remainingMs / (10 * 60_000)) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {pending && remainingMs !== null && remainingMs <= 0 && (
                  <div className="rounded-[10px] border border-line bg-surface px-3 py-2.5">
                    <p className="text-[12px] font-medium text-ink">Hold window ended</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                      Refresh to confirm the release, or cancel to free the seats now.
                    </p>
                    <button
                      type="button"
                      onClick={() => setReload((value) => value + 1)}
                      className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-line-strong bg-white px-2.5 text-[12px] font-medium text-ink transition-colors hover:bg-surface"
                    >
                      {loading ? (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden />
                      ) : (
                        <RefreshCw className="size-3.5" aria-hidden />
                      )}
                      Refresh status
                    </button>
                  </div>
                )}

                {pending && (
                  <div className="rounded-[10px] border border-line bg-white px-3 py-2.5">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
                      <p className="text-[11px] leading-relaxed text-ink-muted">
                        Payment isn&apos;t connected in this build. Nothing has been charged;
                        the booking stays pending until you cancel or the hold ends.
                      </p>
                    </div>
                  </div>
                )}

                {notice && (
                  <div
                    className={cn(
                      "rounded-[10px] border px-3 py-2.5 text-[11px] leading-relaxed",
                      NOTICE_CLASS[notice.tone],
                    )}
                  >
                    <p className="font-medium">{notice.title}</p>
                    <p className="mt-0.5 opacity-80">{notice.message}</p>
                  </div>
                )}

                {pending && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setCancelError(null)
                        setCancelOpen(true)
                      }}
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[9px] border border-line-strong px-4 text-[13px] font-medium text-ink transition-colors hover:border-destructive/40 hover:bg-[#fdf1f1] hover:text-destructive"
                    >
                      <XCircle className="size-4" aria-hidden />
                      Cancel booking
                    </button>
                    {cancelError && (
                      <p className="text-[11px] leading-relaxed font-medium text-destructive">
                        {cancelError}
                      </p>
                    )}
                  </>
                )}

                {!pending && notice?.tone !== "positive" && (
                  <Link
                    href={seatHref}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[9px] bg-brand px-4 text-[13px] font-medium text-white transition-colors hover:bg-brand-dark"
                  >
                    <Search className="size-4" aria-hidden />
                    Book this route again
                  </Link>
                )}

                <Link
                  href="/bookings"
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[9px] text-[12px] font-medium text-ink-muted transition-colors hover:text-ink"
                >
                  <Ticket className="size-3.5" aria-hidden />
                  All bookings
                </Link>
              </div>
            </div>

            <div className="rounded-[14px] border border-line bg-white px-4 py-3.5">
              <div className="flex items-start gap-2">
                <Armchair className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
                <p className="text-[11px] leading-relaxed text-ink-muted">
                  Seats are guaranteed only while this booking stays pending or confirmed.
                  Cancelling or letting the hold end puts them back on sale immediately.
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent showCloseButton={false} className="gap-0 rounded-[14px] bg-white p-0">
          <DialogHeader className="px-5 pt-5">
            <DialogTitle className="text-[17px] font-medium text-ink">
              Cancel this booking?
            </DialogTitle>
            <DialogDescription className="mt-1 text-[13px] leading-relaxed text-ink-muted">
              Your {booking.seatCount} {booking.seatCount === 1 ? "seat" : "seats"} on{" "}
              {booking.trip.trainName} will be released immediately. Nothing was charged in
              this build, so there is no refund to wait for.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mx-0 mt-4 mb-0 rounded-b-[14px] border-line bg-surface/60">
            <DialogClose
              render={
                <button
                  type="button"
                  className="inline-flex h-10 items-center justify-center rounded-[9px] border border-line-strong px-4 text-[13px] font-medium text-ink transition-colors hover:bg-white"
                />
              }
            >
              Keep booking
            </DialogClose>
            <button
              type="button"
              onClick={onCancel}
              disabled={cancelling}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-[9px] bg-destructive px-4 text-[13px] font-medium text-white transition-colors hover:bg-destructive/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {cancelling ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  Cancelling…
                </>
              ) : (
                "Cancel booking"
              )}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
