/**
 * Browser/RSC client for the provisional dated trips (ADR-028).
 *
 * Trip and seat-map reads are public, so guests can inspect the train before signing
 * in. Nothing here sends credentials; the booking writes do (see `lib/bookings.ts`).
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000"
const DHAKA_TIME_ZONE = "Asia/Dhaka"

export type TripStatus = "SCHEDULED" | "DEPARTED" | "CANCELLED" | "COMPLETED"
export type TripClassCode = "AC_CHAIR" | "SNIGDHA" | "SHOVAN"
export type SeatStatus = "AVAILABLE" | "RESERVED" | "BOOKED"

export interface TripClass {
  classCode: TripClassCode
  name: string
  farePoisha: number
  seatsAvailable: number
  totalSeats: number
}

export interface Trip {
  tripId: string
  status: TripStatus
  serviceDate: string
  departureAt: string
  arrivalAt: string
  bookingCutoffAt: string
  bookable: boolean
  train: { id: string; code: string; name: string }
  from: { name: string }
  to: { name: string }
  durationMinutes: number
  classes: TripClass[]
}

export interface SeatMapSeat {
  seatId: string
  label: string
  row: number
  column: number
  status: SeatStatus
  paymentExpiresAt?: string
}

export interface SeatMapCoach {
  code: string
  rows: number
  columns: number
  seats: SeatMapSeat[]
}

export interface SeatMap {
  tripId: string
  classCode: TripClassCode
  className: string
  farePoisha: number
  coaches: SeatMapCoach[]
  updatedAt: string
}

export class TripApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly details?: unknown

  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message)
    this.name = "TripApiError"
    this.status = status
    this.code = code
    this.details = details
  }
}

interface ErrorEnvelope {
  error?: {
    code?: string
    message?: string
    details?: unknown
  }
}

async function apiFetch<T>(path: string, signal?: AbortSignal): Promise<T> {
  let response: Response

  try {
    response = await fetch(`${API_URL}/api/v1${path}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal,
    })
  } catch {
    throw new TripApiError(
      0,
      "Couldn't reach the server. Check that the API is running and try again.",
    )
  }

  let body: unknown = null
  try {
    body = await response.json()
  } catch {
    // A proxy or HTML error page falls through to the generic message below.
  }

  if (!response.ok) {
    const error = (body as ErrorEnvelope | null)?.error
    throw new TripApiError(
      response.status,
      error?.message ?? "The trip couldn't be loaded. Try again.",
      error?.code,
      error?.details,
    )
  }

  if (!body || typeof body !== "object" || !("data" in body)) {
    throw new TripApiError(response.status, "The API returned an unexpected response.")
  }

  return body as T
}

export async function getTripForTrain(
  trainId: string,
  serviceDate: string,
  signal?: AbortSignal,
): Promise<Trip> {
  const query = new URLSearchParams({ trainId, serviceDate })
  const body = await apiFetch<{ data: Trip }>(`/trips?${query.toString()}`, signal)
  return body.data
}

export async function getTripById(tripId: string, signal?: AbortSignal): Promise<Trip> {
  const body = await apiFetch<{ data: Trip }>(`/trips/${tripId}`, signal)
  return body.data
}

export async function getSeatMap(
  tripId: string,
  classCode: TripClassCode,
  signal?: AbortSignal,
): Promise<SeatMap> {
  const query = new URLSearchParams({ classCode })
  const body = await apiFetch<{ data: SeatMap }>(
    `/trips/${tripId}/seat-map?${query.toString()}`,
    signal,
  )
  return body.data
}

export function formatBdt(poisha: number): string {
  if (!Number.isFinite(poisha)) return "৳—"
  const taka = poisha / 100
  const fractionDigits = Number.isInteger(taka) ? 0 : 2
  return `৳${taka.toLocaleString("en-US", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  })}`
}

interface DateParts {
  year: number
  month: number
  day: number
}

function parseIsoDate(value: string): DateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) }
}

/** Today's Dhaka calendar date, independent of the browser's own time zone. */
export function dhakaTodayIso(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: DHAKA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now)

  const read = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? ""

  return `${read("year")}-${read("month")}-${read("day")}`
}

export function addDaysIso(date: string, days: number): string {
  const parts = parseIsoDate(date)
  if (!parts) return date
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days))
    .toISOString()
    .slice(0, 10)
}

export function formatServiceDate(
  serviceDate: string,
  options: { weekday?: boolean; year?: boolean } = {},
): string {
  const parts = parseIsoDate(serviceDate)
  if (!parts) return serviceDate

  // Noon UTC is the same calendar day at +06:00, so formatting cannot slip a day.
  const instant = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12))
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: DHAKA_TIME_ZONE,
    weekday: options.weekday === false ? undefined : "short",
    day: "numeric",
    month: "short",
    year: options.year === false ? undefined : "numeric",
  }).format(instant)
}

export interface ServiceDateChip {
  weekday: string
  day: string
  month: string
}

/** Compact pieces for the horizontal date strip. */
export function serviceDateChip(serviceDate: string): ServiceDateChip {
  const parts = parseIsoDate(serviceDate)
  if (!parts) return { weekday: "—", day: "—", month: "—" }

  const instant = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12))
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: DHAKA_TIME_ZONE,
    weekday: "short",
    day: "2-digit",
    month: "short",
  })
  const values = formatter.formatToParts(instant)
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    values.find((part) => part.type === type)?.value ?? ""

  return { weekday: read("weekday"), day: read("day"), month: read("month") }
}

/**
 * First date that still has a bookable departure. The provisional train time is
 * 08:00 Dhaka and booking closes 30 minutes earlier, so opening "today" after 07:30
 * would always land on a closed trip.
 */
export function defaultBookingDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: DHAKA_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now)
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? "0")

  const minutesNow = read("hour") * 60 + read("minute")
  const today = dhakaTodayIso(now)
  return minutesNow < 7 * 60 + 30 ? today : addDaysIso(today, 1)
}

export function formatClock(instant: string): string {
  const date = new Date(instant)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: DHAKA_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date)
}

export function formatTripDateTime(instant: string): string {
  const date = new Date(instant)
  if (Number.isNaN(date.getTime())) return "—"
  return `${new Intl.DateTimeFormat("en-GB", {
    timeZone: DHAKA_TIME_ZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date)} · ${formatClock(instant)}`
}

/** Adds a calendar day when the arrival is overnight, matching the ticket copy. */
export function arrivalDayOffset(departureAt: string, arrivalAt: string): number {
  const parse = (value: string) => {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: DHAKA_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(value))
    const read = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((part) => part.type === type)?.value ?? "0"
    return Date.UTC(Number(read("year")), Number(read("month")) - 1, Number(read("day")))
  }

  const days = Math.round((parse(arrivalAt) - parse(departureAt)) / 86_400_000)
  return Math.max(0, days)
}

export function formatStationName(value: string): string {
  return value
    .toLowerCase()
    .replace(/(^|[\s-])(\p{L})/gu, (_, separator: string, letter: string) =>
      `${separator}${letter.toUpperCase()}`,
    )
    .replace(/'(\p{L})/gu, (_, letter: string) => `'${letter.toUpperCase()}`)
}
