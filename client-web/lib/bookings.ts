/**
 * Authenticated booking API client.
 *
 * The browser calls the Express API directly with `credentials: include`; Next never
 * verifies the session cookie itself (ARCHITECTURE_RECONCILIATION.md §7). Failures
 * keep the server's error code so the UI can react to `SEAT_UNAVAILABLE` and
 * `STATE_CONFLICT` without parsing messages.
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000"

export type BookingStatus =
  | "PENDING_PAYMENT"
  | "CONFIRMED"
  | "PAYMENT_EXCEPTION"
  | "EXPIRED"
  | "CANCELLED"
  | "REFUNDED"

export type Gender = "MALE" | "FEMALE" | "OTHER"

export interface BookingTrip {
  trainCode: string
  trainName: string
  fromName: string
  toName: string
  serviceDate: string
  departureAt: string
  arrivalAt: string
  durationMinutes: number
}

export interface BookingSeat {
  seatId: string
  label: string
  coachCode: string
}

export interface BookingSummary {
  id: string
  pnr: string
  status: BookingStatus
  trip: BookingTrip
  classCode: string
  className: string
  seats: BookingSeat[]
  seatCount: number
  totalAmountPoisha: number
  expiresAt: string
  createdAt: string
}

export interface BookingPassenger {
  name: string
  age: number
  gender: Gender
  seatLabel: string
  farePoisha: number
}

export interface BookingDetail extends BookingSummary {
  passengers: BookingPassenger[]
  contact: { email: string; phone: string }
  confirmedAt: string | null
  cancelledAt: string | null
  cancellationReason: string | null
  refundEligible: boolean
  refundReason: "PASSENGER_CANCEL" | "TRIP_CANCELLED" | "PAYMENT_EXCEPTION" | null
}

export interface BookingListResult {
  items: BookingSummary[]
  nextCursor: string | null
  hasMore: boolean
}

export interface CreateBookingPassenger {
  seatId: string
  name: string
  age: number
  gender: Gender
  idNumber?: string
}

export interface CreateBookingInput {
  tripId: string
  passengers: CreateBookingPassenger[]
  contact: { email: string; phone: string }
  expectedTotalPoisha?: number
}

export class BookingApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly details?: unknown

  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message)
    this.name = "BookingApiError"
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

interface RequestOptions {
  method?: "GET" | "POST"
  body?: unknown
  idempotencyKey?: string
  signal?: AbortSignal
}

async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" }
  if (options.body !== undefined) headers["Content-Type"] = "application/json"
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey

  let response: Response
  try {
    response = await fetch(`${API_URL}/api/v1${path}`, {
      method: options.method ?? "GET",
      headers,
      credentials: "include",
      cache: "no-store",
      signal: options.signal,
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
    })
  } catch {
    throw new BookingApiError(
      0,
      "Couldn't reach the server. Check your connection and try again.",
    )
  }

  let body: unknown = null
  try {
    body = await response.json()
  } catch {
    // Non-JSON failures degrade to the generic message below.
  }

  if (!response.ok) {
    const error = (body as ErrorEnvelope | null)?.error
    throw new BookingApiError(
      response.status,
      error?.message ?? "That action didn't go through. Try again.",
      error?.code,
      error?.details,
    )
  }

  if (!body || typeof body !== "object" || !("data" in body)) {
    throw new BookingApiError(response.status, "The API returned an unexpected response.")
  }

  return body as T
}

export async function createBooking(
  input: CreateBookingInput,
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<BookingDetail> {
  const body = await apiFetch<{ data: BookingDetail }>("/bookings", {
    method: "POST",
    body: input,
    idempotencyKey,
    signal,
  })
  return body.data
}

export async function listBookings(
  params: { statuses?: BookingStatus[]; cursor?: string; limit?: number } = {},
  signal?: AbortSignal,
): Promise<BookingListResult> {
  const query = new URLSearchParams()
  if (params.statuses && params.statuses.length > 0) {
    query.set("status", params.statuses.join(","))
  }
  if (params.cursor) query.set("cursor", params.cursor)
  if (params.limit) query.set("limit", String(params.limit))

  const suffix = query.toString()
  const body = await apiFetch<{
    data: BookingSummary[]
    meta: { nextCursor: string | null; hasMore: boolean }
  }>(`/bookings${suffix ? `?${suffix}` : ""}`, { signal })

  return {
    items: body.data,
    nextCursor: body.meta.nextCursor,
    hasMore: body.meta.hasMore,
  }
}

export async function getBooking(
  id: string,
  signal?: AbortSignal,
): Promise<BookingDetail> {
  const body = await apiFetch<{ data: BookingDetail }>(`/bookings/${id}`, { signal })
  return body.data
}

export async function cancelBooking(
  id: string,
  reason?: string,
  signal?: AbortSignal,
): Promise<BookingDetail> {
  const body = await apiFetch<{ data: BookingDetail }>(`/bookings/${id}/cancel`, {
    method: "POST",
    body: reason?.trim() ? { reason: reason.trim() } : {},
    signal,
  })
  return body.data
}

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  PENDING_PAYMENT: "Payment pending",
  CONFIRMED: "Confirmed",
  PAYMENT_EXCEPTION: "Payment exception",
  EXPIRED: "Expired",
  CANCELLED: "Cancelled",
  REFUNDED: "Refunded",
}

export type BookingStatusTone = "pending" | "positive" | "warning" | "muted"

export const BOOKING_STATUS_TONE: Record<BookingStatus, BookingStatusTone> = {
  PENDING_PAYMENT: "pending",
  CONFIRMED: "positive",
  PAYMENT_EXCEPTION: "warning",
  EXPIRED: "muted",
  CANCELLED: "muted",
  REFUNDED: "muted",
}

export const GENDER_LABEL: Record<Gender, string> = {
  MALE: "Male",
  FEMALE: "Female",
  OTHER: "Other",
}
