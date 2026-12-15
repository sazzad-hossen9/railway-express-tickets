import type { Gender } from "@/lib/bookings"
import type { Trip, TripClassCode } from "@/lib/trips"

/**
 * Client-only draft carried across the three booking steps.
 *
 * Seats are not held while the passenger types (ADR-020), so nothing here is a
 * reservation. The server re-prices and re-checks every seat inside the create
 * transaction; this draft only saves the passenger from retyping.
 */

const STORAGE_KEY = "railbondhu:booking-draft:v1"

export interface DraftSeat {
  seatId: string
  label: string
  coachCode: string
}

export interface DraftPassenger {
  seatId: string
  name: string
  age: number | null
  gender: Gender | null
}

export interface BookingDraft {
  trainId: string
  tripId: string
  trainCode: string
  trainName: string
  fromName: string
  toName: string
  serviceDate: string
  departureAt: string
  arrivalAt: string
  durationMinutes: number
  classCode: TripClassCode
  className: string
  farePoisha: number
  seats: DraftSeat[]
  passengers: DraftPassenger[]
  contact: { email: string; phone: string }
  updatedAt: string
}

function isDraftSeat(value: unknown): value is DraftSeat {
  if (!value || typeof value !== "object") return false
  const seat = value as Partial<DraftSeat>
  return (
    typeof seat.seatId === "string" &&
    typeof seat.label === "string" &&
    typeof seat.coachCode === "string"
  )
}

function isDraftPassenger(value: unknown): value is DraftPassenger {
  if (!value || typeof value !== "object") return false
  const passenger = value as Partial<DraftPassenger>
  return (
    typeof passenger.seatId === "string" &&
    typeof passenger.name === "string" &&
    (passenger.age === null || typeof passenger.age === "number") &&
    (passenger.gender === null ||
      passenger.gender === "MALE" ||
      passenger.gender === "FEMALE" ||
      passenger.gender === "OTHER")
  )
}

export function saveBookingDraft(draft: BookingDraft): void {
  if (typeof window === "undefined") return
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft))
  } catch {
    // Private mode or a full quota: the next step shows its empty state instead of
    // pretending the draft was saved.
  }
}

export function loadBookingDraft(): BookingDraft | null {
  if (typeof window === "undefined") return null

  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null

    const value = JSON.parse(raw) as Partial<BookingDraft>
    if (
      typeof value.trainId !== "string" ||
      typeof value.tripId !== "string" ||
      typeof value.classCode !== "string" ||
      typeof value.farePoisha !== "number" ||
      !Array.isArray(value.seats) ||
      value.seats.length === 0 ||
      !value.seats.every(isDraftSeat) ||
      !Array.isArray(value.passengers) ||
      !value.passengers.every(isDraftPassenger) ||
      !value.contact ||
      typeof value.contact.email !== "string" ||
      typeof value.contact.phone !== "string" ||
      typeof value.serviceDate !== "string"
    ) {
      return null
    }

    return value as BookingDraft
  } catch {
    return null
  }
}

export function clearBookingDraft(): void {
  if (typeof window === "undefined") return
  try {
    window.sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nothing useful to do; the next create still goes through the API.
  }
}

export function draftFromTrip(
  trip: Trip,
  classCode: TripClassCode,
  seats: DraftSeat[],
  contact: { email: string; phone: string } = { email: "", phone: "" },
): BookingDraft {
  const travelClass = trip.classes.find((item) => item.classCode === classCode)

  return {
    trainId: trip.train.id,
    tripId: trip.tripId,
    trainCode: trip.train.code,
    trainName: trip.train.name,
    fromName: trip.from.name,
    toName: trip.to.name,
    serviceDate: trip.serviceDate,
    departureAt: trip.departureAt,
    arrivalAt: trip.arrivalAt,
    durationMinutes: trip.durationMinutes,
    classCode,
    className: travelClass?.name ?? classCode,
    farePoisha: travelClass?.farePoisha ?? 0,
    seats,
    passengers: seats.map((seat) => ({
      seatId: seat.seatId,
      name: "",
      age: null,
      gender: null,
    })),
    contact,
    updatedAt: new Date().toISOString(),
  }
}
