"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CreditCard,
  Loader2,
  ShieldCheck,
  Ticket,
} from "lucide-react"

import { BookingStepper } from "@/components/booking/booking-stepper"
import { BookingDraftSummary } from "@/components/booking/booking-summary"
import {
  clearBookingDraft,
  loadBookingDraft,
  type BookingDraft,
} from "@/lib/booking-draft"
import {
  BOOKING_STATUS_LABEL,
  BookingApiError,
  createBooking,
  GENDER_LABEL,
} from "@/lib/bookings"
import { formatServiceDate, formatStationName, formatTripDateTime } from "@/lib/trips"

const IDEMPOTENCY_STORAGE_KEY = "railbondhu:booking-idempotency:v1"
const PAYMENT_NOTE =
  "Online payment isn't connected in this build. Confirming creates the booking and holds the seats for 10 minutes — no money is charged, and you can cancel any time before the hold expires."

interface ReviewErrorDetails {
  reason?: string
  totalAmountPoisha?: number
  seatLabels?: string[]
  limit?: number
  status?: string
}

type RecoveryAction = "seats" | "bookings" | "signin"

interface ReviewError {
  title: string
  message: string
  action: RecoveryAction
}

function payloadFingerprint(draft: BookingDraft): string {
  return JSON.stringify({
    tripId: draft.tripId,
    seats: draft.seats.map((seat) => seat.seatId).sort(),
    passengers: draft.passengers
      .map((passenger) => ({
        seatId: passenger.seatId,
        name: passenger.name,
        age: passenger.age,
        gender: passenger.gender,
      }))
      .sort((left, right) => left.seatId.localeCompare(right.seatId)),
    contact: draft.contact,
    farePoisha: draft.farePoisha,
  })
}

function makeIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return `bk-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

/**
 * Reuses one idempotency key for the same draft, so a retry after a dropped response
 * returns the original booking instead of creating a second one. A changed draft
 * (different seats or passengers) gets a fresh key.
 */
function idempotencyKeyFor(draft: BookingDraft): string {
  const fingerprint = payloadFingerprint(draft)

  try {
    const raw = window.sessionStorage.getItem(IDEMPOTENCY_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as { fingerprint?: string; key?: string }
      if (parsed.fingerprint === fingerprint && typeof parsed.key === "string") {
        return parsed.key
      }
    }
  } catch {
    // An unreadable store falls through to a fresh key.
  }

  const key = makeIdempotencyKey()
  try {
    window.sessionStorage.setItem(
      IDEMPOTENCY_STORAGE_KEY,
      JSON.stringify({ fingerprint, key }),
    )
  } catch {
    // A full or blocked store only costs the replay protection.
  }
  return key
}

function clearIdempotencyKey(): void {
  try {
    window.sessionStorage.removeItem(IDEMPOTENCY_STORAGE_KEY)
  } catch {
    // Nothing to clean up.
  }
}

function isDraftComplete(draft: BookingDraft): boolean {
  if (draft.seats.length === 0 || draft.passengers.length !== draft.seats.length) {
    return false
  }
  if (draft.contact.email.trim() === "" || draft.contact.phone.trim() === "") return false

  return draft.seats.every((seat) => {
    const passenger = draft.passengers.find((item) => item.seatId === seat.seatId)
    return Boolean(
      passenger &&
        passenger.name.trim().length >= 2 &&
        typeof passenger.age === "number" &&
        passenger.gender,
    )
  })
}

function describeError(error: BookingApiError): ReviewError {
  const details = (error.details ?? {}) as ReviewErrorDetails

  if (error.status === 401) {
    return {
      title: "Your session expired",
      message: "Sign in again to finish this booking. Your seats are not held yet.",
      action: "signin",
    }
  }

  if (error.code === "SEAT_UNAVAILABLE") {
    const labels = details.seatLabels?.length ? ` (${details.seatLabels.join(", ")})` : ""
    return {
      title: "Those seats were just taken",
      message: `Another passenger completed a booking for your selection${labels}. Pick different seats to continue.`,
      action: "seats",
    }
  }

  if (error.code === "STATE_CONFLICT") {
    if (details.reason === "PRICE_MISMATCH") {
      return {
        title: "The fare changed",
        message:
          details.totalAmountPoisha === undefined
            ? "The server re-priced this journey. Reopen the seat map to review the current fare."
            : "The server re-priced this journey. Reopen the seat map to review the current total before booking.",
        action: "seats",
      }
    }

    if (details.reason === "UNPAID_BOOKING_LIMIT") {
      return {
        title: "You have too many unpaid bookings",
        message: `A passenger can hold ${details.limit ?? 3} unpaid bookings at a time. Cancel a pending booking before starting another.`,
        action: "bookings",
      }
    }

    return {
      title: "This trip is no longer open",
      message:
        "Booking closes 30 minutes before departure. Choose another date or train to continue.",
      action: "seats",
    }
  }

  if (error.code === "BOOKING_EXPIRED") {
    return {
      title: "The booking window closed",
      message: "The seats were released. Choose another date or train to continue.",
      action: "seats",
    }
  }

  return {
    title: error.status === 0 ? "Couldn't reach the server" : "The booking didn't go through",
    message: error.message,
    action: "seats",
  }
}

/**
 * Review step. Creating the booking is the only server write in the flow: the API
 * re-prices the seats, re-checks availability inside a transaction and answers with a
 * `PENDING_PAYMENT` booking because no payment provider is connected yet.
 */
export function BookingReview() {
  const router = useRouter()
  const [draft, setDraft] = useState<BookingDraft | null>(null)
  const [draftState, setDraftState] = useState<"loading" | "ready" | "missing" | "incomplete">(
    "loading",
  )
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<ReviewError | null>(null)

  useEffect(() => {
    function load() {
      const stored = loadBookingDraft()
      if (!stored) {
        setDraftState("missing")
        return
      }

      setDraft(stored)
      setDraftState(isDraftComplete(stored) ? "ready" : "incomplete")
    }

    load()
  }, [])

  const onConfirm = async () => {
    if (!draft || submitting) return

    setSubmitting(true)
    setError(null)

    const idempotencyKey = idempotencyKeyFor(draft)
    const input = {
      tripId: draft.tripId,
      passengers: draft.seats.map((seat) => {
        const passenger = draft.passengers.find((item) => item.seatId === seat.seatId)
        return {
          seatId: seat.seatId,
          name: passenger?.name.trim() ?? "",
          age: passenger?.age ?? 0,
          gender: passenger?.gender ?? "OTHER",
        }
      }),
      contact: {
        email: draft.contact.email.trim().toLowerCase(),
        phone: draft.contact.phone.trim(),
      },
      expectedTotalPoisha: draft.farePoisha * draft.seats.length,
    }

    try {
      const booking = await createBooking(input, idempotencyKey)
      clearBookingDraft()
      clearIdempotencyKey()
      router.push(`/bookings/${booking.id}?created=1`)
    } catch (caught) {
      const apiError =
        caught instanceof BookingApiError
          ? caught
          : new BookingApiError(0, "Something went wrong. Try again in a moment.")

      if (apiError.status === 401) {
        router.push(`/sign-in?next=${encodeURIComponent("/bookings/new/review")}`)
        return
      }

      setError(describeError(apiError))
      setSubmitting(false)
    }
  }

  if (draftState === "loading") {
    return (
      <div className="min-h-[70vh] bg-surface/60 pb-16">
        <BookingStepper current={3} />
        <div className="mx-auto w-full max-w-[1240px] px-4 pt-6 sm:px-6 lg:pt-8">
          <div className="h-8 w-48 animate-pulse rounded bg-surface-2 motion-reduce:animate-none" />
          <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_336px]">
            <div className="h-72 animate-pulse rounded-[14px] border border-line bg-white motion-reduce:animate-none" />
            <div className="hidden h-56 animate-pulse rounded-[14px] border border-line bg-white motion-reduce:animate-none lg:block" />
          </div>
        </div>
      </div>
    )
  }

  if (draftState === "missing" || draftState === "incomplete" || !draft) {
    const incomplete = draftState === "incomplete"

    return (
      <div className="min-h-[70vh] bg-surface/60 pb-16">
        <BookingStepper current={3} />
        <div className="mx-auto w-full max-w-[720px] px-4 py-14 sm:px-6 lg:py-20">
          <div className="rounded-[14px] border border-line bg-white px-6 py-10 text-center">
            <Ticket className="mx-auto size-6 text-brand" aria-hidden />
            <h1 className="mt-3 text-[20px] font-medium text-ink">
              {incomplete ? "Passenger details are incomplete" : "Your booking draft expired"}
            </h1>
            <p className="mx-auto mt-2 max-w-[440px] text-[14px] leading-relaxed text-ink-muted">
              {incomplete
                ? "Finish the passenger names, ages and contact details before confirming the booking."
                : "A booking is built from the seats you select. Pick a train, class and seats to start again."}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Link
                href={incomplete ? "/bookings/new" : "/search"}
                className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-brand px-4 text-[14px] font-medium text-white transition-colors hover:bg-brand-dark"
              >
                {incomplete ? "Finish passenger details" : "Search trains"}
              </Link>
              <Link
                href="/bookings"
                className="inline-flex h-10 items-center rounded-[10px] border border-line-strong px-4 text-[14px] font-medium text-ink transition-colors hover:bg-surface"
              >
                My bookings
              </Link>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const seatHref = `/trains/${draft.trainId}?date=${encodeURIComponent(draft.serviceDate)}`

  return (
    <div className="min-h-[70vh] bg-surface/60 pb-16">
      <BookingStepper current={3} />

      <div className="mx-auto w-full max-w-[1240px] px-4 pt-5 sm:px-6 lg:pt-8">
        <Link
          href="/bookings/new"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-brand transition-colors hover:text-brand-dark"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          Edit passenger details
        </Link>

        <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_336px] lg:items-start">
          <div className="min-w-0 space-y-5">
            <header>
              <h1 className="text-[24px] leading-tight font-medium tracking-[-0.01em] text-ink sm:text-[28px]">
                Review your booking
              </h1>
              <p className="mt-1.5 text-[13px] leading-relaxed text-ink-muted sm:text-[14px]">
                {formatStationName(draft.fromName)} → {formatStationName(draft.toName)} ·{" "}
                {formatServiceDate(draft.serviceDate)} · {draft.className}
              </p>
            </header>

            {error && (
              <div
                role="alert"
                className="rounded-[12px] border border-destructive/30 bg-[#fdf1f1] px-4 py-3.5"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-ink">{error.title}</p>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-ink-muted">
                      {error.message}
                    </p>
                    {error.action === "bookings" && (
                      <Link
                        href="/bookings"
                        className="mt-2 inline-flex text-[12px] font-medium text-brand underline-offset-2 hover:underline"
                      >
                        Open my bookings
                      </Link>
                    )}
                    {error.action === "seats" && (
                      <Link
                        href={seatHref}
                        className="mt-2 inline-flex text-[12px] font-medium text-brand underline-offset-2 hover:underline"
                      >
                        Change seats
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            )}

            <section className="rounded-[14px] border border-line bg-white p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <CalendarDays className="size-4 text-brand" aria-hidden />
                <h2 className="text-[15px] font-medium text-ink">Journey</h2>
              </div>
              <dl className="mt-3 grid gap-3 text-[13px] sm:grid-cols-2">
                <div>
                  <dt className="text-[11px] font-medium tracking-[0.06em] text-ink-muted uppercase">
                    Train
                  </dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {draft.trainName}{" "}
                    <span className="font-mono text-[12px] font-normal text-ink-muted">
                      #{draft.trainCode}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium tracking-[0.06em] text-ink-muted uppercase">
                    Travel date
                  </dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {formatServiceDate(draft.serviceDate)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium tracking-[0.06em] text-ink-muted uppercase">
                    Departs
                  </dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {formatTripDateTime(draft.departureAt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium tracking-[0.06em] text-ink-muted uppercase">
                    Class
                  </dt>
                  <dd className="mt-0.5 font-medium text-ink">{draft.className}</dd>
                </div>
              </dl>
            </section>

            <section className="rounded-[14px] border border-line bg-white p-4 sm:p-5">
              <h2 className="text-[15px] font-medium text-ink">Passengers</h2>
              <ul className="mt-3 divide-y divide-line">
                {draft.seats.map((seat) => {
                  const passenger = draft.passengers.find(
                    (item) => item.seatId === seat.seatId,
                  )
                  return (
                    <li
                      key={seat.seatId}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-ink">
                          {passenger?.name}
                        </p>
                        <p className="mt-0.5 text-[12px] text-ink-muted">
                          {passenger?.age} yrs ·{" "}
                          {passenger?.gender ? GENDER_LABEL[passenger.gender] : "—"}
                        </p>
                      </div>
                      <span className="rounded-[6px] bg-brand-tint px-2 py-1 font-mono text-[11px] font-medium text-brand-deep">
                        {seat.label}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </section>

            <section className="rounded-[14px] border border-line bg-white p-4 sm:p-5">
              <h2 className="text-[15px] font-medium text-ink">Contact</h2>
              <p className="mt-2 text-[13px] text-ink">{draft.contact.email}</p>
              <p className="mt-0.5 text-[13px] text-ink-muted">{draft.contact.phone}</p>
              <p className="mt-3 border-t border-line pt-3 text-[12px] leading-relaxed text-ink-muted">
                This address and number receive the booking confirmation. Journey
                reminders are not enabled in this build.
              </p>
            </section>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-[94px]">
            <BookingDraftSummary draft={draft}>
              <div className="rounded-[10px] border border-gold/40 bg-[#fdf8ec] px-3 py-2.5">
                <div className="flex items-start gap-2">
                  <CreditCard className="mt-0.5 size-4 shrink-0 text-[#8a6419]" aria-hidden />
                  <p className="text-[11px] leading-relaxed text-[#7a5a17]">{PAYMENT_NOTE}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={onConfirm}
                disabled={submitting}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-brand px-4 text-[14px] font-medium text-white transition-colors hover:bg-brand-dark disabled:cursor-not-allowed disabled:bg-line-strong disabled:text-ink-muted"
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                    Creating booking…
                  </>
                ) : (
                  <>
                    <ShieldCheck className="size-4" aria-hidden />
                    Confirm &amp; hold seats
                  </>
                )}
              </button>

              <p className="text-center text-[11px] leading-relaxed text-ink-subtle">
                The server checks availability and fare again when you confirm. The
                booking starts as {BOOKING_STATUS_LABEL.PENDING_PAYMENT.toLowerCase()}.
              </p>
            </BookingDraftSummary>
          </aside>
        </div>
      </div>
    </div>
  )
}
