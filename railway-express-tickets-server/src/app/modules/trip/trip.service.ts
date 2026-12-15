import { Types } from "mongoose";

import { AppError } from "../../errors/AppError.ts";
import {
  addServiceDays,
  dhakaToday,
  dhakaWallClockToUtc,
  parseCalendarDate,
  MAX_TRIP_ADVANCE_DAYS,
} from "../../utils/dhaka.ts";
import * as bookingRepository from "../booking/booking.repository.ts";
import * as trainRepository from "../train/train.repository.ts";
import type {
  SeatMapCoachDto,
  SeatMapDto,
  SeatMapQuery,
  SeatMapSeatDto,
  TripDto,
  TripLookupQuery,
  TripStatus,
} from "./trip.interface.ts";
import {
  TRIP_CLASS_DEFINITIONS,
  buildClassCoaches,
  fareForClass,
  findTripClass,
  totalSeatsForClass,
  type TripClassDefinition,
} from "./trip.layout.ts";
import type { TripDocument } from "./trip.model.ts";
import * as tripRepository from "./trip.repository.ts";

/**
 * Provisional dated trips (ADR-028).
 *
 * A trip is created lazily the first time someone opens a train for a date, because
 * there is no schedule/trip-generation job yet. The departure is provisionally 08:00
 * Asia/Dhaka and class fares are derived from the journey duration. Every read
 * recomputes the same layout, so the seat map and booking creation cannot disagree.
 */

/** BUSINESS_LOGIC.md §9: no new booking within 30 minutes of departure. */
export const BOOKING_CUTOFF_MINUTES = 30;

/** Provisional departure until schedules exist (existing train form has no time). */
const PROVISIONAL_DEPARTURE_MINUTES = 8 * 60;

function tripNotFound(): AppError {
  return new AppError("NOT_FOUND", "Trip not found.");
}

function trainNotBookable(): AppError {
  return new AppError("NOT_FOUND", "This train is not open for booking.");
}

function invalidServiceDate(message: string): AppError {
  return new AppError("VALIDATION_ERROR", "Request validation failed.", {
    details: [{ path: "serviceDate", message }],
  });
}

function isDateWithinHorizon(serviceDate: string, now: Date): boolean {
  const today = dhakaToday(now);
  const last = addServiceDays(today, MAX_TRIP_ADVANCE_DAYS);
  return serviceDate >= today && serviceDate <= last;
}

function bookingCutoffFor(departureAt: Date): Date {
  return new Date(departureAt.getTime() - BOOKING_CUTOFF_MINUTES * 60_000);
}

function toTripStatus(value: string): TripStatus {
  return value === "DEPARTED" || value === "CANCELLED" || value === "COMPLETED"
    ? value
    : "SCHEDULED";
}

interface Availability {
  availableByClass: Map<string, number>;
}

async function loadAvailability(trip: TripDocument, now: Date): Promise<Availability> {
  const activeSeats = await bookingRepository.findActiveSeatsForTrip(trip._id);

  const ownerIds = [...new Set(activeSeats.map((seat) => seat.bookingId.toString()))].map(
    (id) => new Types.ObjectId(id),
  );
  const owners = await bookingRepository.findSeatOwners(ownerIds);

  const taken = new Set<string>();
  for (const seat of activeSeats) {
    const owner = owners.get(seat.bookingId.toString());
    if (!owner) continue;

    // A pending booking past its expiry is treated as free even if its lazy release
    // has not completed; the release call runs before this on every read anyway.
    if (owner.status === "PENDING_PAYMENT" && owner.expiresAt.getTime() <= now.getTime()) {
      continue;
    }

    if (owner.status === "PENDING_PAYMENT" || owner.status === "CONFIRMED") {
      taken.add(seat.seatId);
    }
  }

  const availableByClass = new Map<string, number>();
  for (const definition of TRIP_CLASS_DEFINITIONS) {
    const total = totalSeatsForClass(definition);
    const coaches = buildClassCoaches(trip._id.toString(), definition);
    const takenInClass = coaches
      .flatMap((coach) => coach.seats)
      .filter((seat) => taken.has(seat.seatId)).length;

    availableByClass.set(definition.classCode, Math.max(0, total - takenInClass));
  }

  return { availableByClass };
}

function toTripDto(
  trip: TripDocument,
  availability: Availability,
  trainActive: boolean,
  now: Date,
): TripDto {
  const cutoff = bookingCutoffFor(trip.departureAt);
  const status = toTripStatus(trip.status);
  const bookable =
    status === "SCHEDULED" &&
    trainActive &&
    now.getTime() < cutoff.getTime() &&
    isDateWithinHorizon(trip.serviceDate, now);

  return {
    tripId: trip._id.toString(),
    status,
    serviceDate: trip.serviceDate,
    departureAt: trip.departureAt.toISOString(),
    arrivalAt: trip.arrivalAt.toISOString(),
    bookingCutoffAt: cutoff.toISOString(),
    bookable,
    train: {
      id: trip.trainId.toString(),
      code: trip.trainCode,
      name: trip.trainName,
    },
    from: { name: trip.fromStation },
    to: { name: trip.toStation },
    durationMinutes: trip.durationMinutes,
    classes: TRIP_CLASS_DEFINITIONS.map((definition) => ({
      classCode: definition.classCode,
      name: definition.name,
      farePoisha: fareForClass(trip.durationMinutes, definition),
      seatsAvailable: availability.availableByClass.get(definition.classCode) ?? 0,
      totalSeats: totalSeatsForClass(definition),
    })),
  };
}

async function buildTripDto(trip: TripDocument, now: Date): Promise<TripDto> {
  const train = await trainRepository.findTrainById(trip.trainId.toString());
  const availability = await loadAvailability(trip, now);
  return toTripDto(trip, availability, Boolean(train?.active), now);
}

/**
 * Opens the trip for a train and date, creating it on first use. Guests may call this:
 * the response contains no passenger or booking data.
 */
export async function getOrCreateTripForTrain(
  query: TripLookupQuery,
  now: Date = new Date(),
): Promise<TripDto> {
  if (!Types.ObjectId.isValid(query.trainId)) {
    throw new AppError("VALIDATION_ERROR", "Request validation failed.", {
      details: [{ path: "trainId", message: "Train id must be a 24-character hex id." }],
    });
  }

  if (!parseCalendarDate(query.serviceDate)) {
    throw invalidServiceDate("Choose a real date in YYYY-MM-DD format.");
  }

  if (!isDateWithinHorizon(query.serviceDate, now)) {
    throw invalidServiceDate(
      `Bookings open for the next ${MAX_TRIP_ADVANCE_DAYS} days, starting today.`,
    );
  }

  const train = await trainRepository.findTrainById(query.trainId);
  if (
    !train ||
    !train.active ||
    typeof train.fromStation !== "string" ||
    typeof train.toStation !== "string" ||
    typeof train.durationMinutes !== "number"
  ) {
    throw trainNotBookable();
  }

  const departureAt = dhakaWallClockToUtc(
    query.serviceDate,
    PROVISIONAL_DEPARTURE_MINUTES,
  );
  const arrivalAt = new Date(departureAt.getTime() + train.durationMinutes * 60_000);

  const trip = await tripRepository.findOrCreateTrip({
    trainId: train._id,
    trainCode: train.code,
    trainName: train.name,
    fromStation: train.fromStation,
    toStation: train.toStation,
    durationMinutes: train.durationMinutes,
    serviceDate: query.serviceDate,
    departureAt,
    arrivalAt,
  });

  await bookingRepository.releaseExpiredBookings(now, trip._id);
  return buildTripDto(trip, now);
}

export async function getTripById(
  tripId: string,
  now: Date = new Date(),
): Promise<TripDto> {
  const trip = await tripRepository.findTripById(tripId);
  if (!trip) throw tripNotFound();

  await bookingRepository.releaseExpiredBookings(now, trip._id);
  return buildTripDto(trip, now);
}

/** Marks a layout seat with the status derived from the active booking, if any. */
function seatStatus(
  seat: { seatId: string },
  activeSeatByKey: Map<string, { status: string; expiresAt: Date }>,
  now: Date,
): { status: SeatMapSeatDto["status"]; paymentExpiresAt?: string } {
  const owner = activeSeatByKey.get(seat.seatId);
  if (!owner) return { status: "AVAILABLE" };

  if (owner.status === "CONFIRMED") return { status: "BOOKED" };

  if (owner.status === "PENDING_PAYMENT") {
    if (owner.expiresAt.getTime() <= now.getTime()) return { status: "AVAILABLE" };
    return { status: "RESERVED", paymentExpiresAt: owner.expiresAt.toISOString() };
  }

  return { status: "AVAILABLE" };
}

export async function getSeatMap(
  tripId: string,
  query: SeatMapQuery,
  now: Date = new Date(),
): Promise<SeatMapDto> {
  const trip = await tripRepository.findTripById(tripId);
  if (!trip) throw tripNotFound();

  const definition = findTripClass(query.classCode);
  if (!definition) {
    throw new AppError("VALIDATION_ERROR", "Request validation failed.", {
      details: [{ path: "classCode", message: "Choose a known travel class." }],
    });
  }

  await bookingRepository.releaseExpiredBookings(now, trip._id);

  const activeSeats = await bookingRepository.findActiveSeatsForTrip(trip._id);
  const ownerIds = [...new Set(activeSeats.map((seat) => seat.bookingId.toString()))].map(
    (id) => new Types.ObjectId(id),
  );
  const owners = await bookingRepository.findSeatOwners(ownerIds);

  const activeSeatByKey = new Map(
    activeSeats.map((seat) => {
      const owner = owners.get(seat.bookingId.toString());
      return [
        seat.seatId,
        {
          status: owner?.status ?? "PENDING_PAYMENT",
          expiresAt: owner?.expiresAt ?? new Date(0),
        },
      ] as const;
    }),
  );

  const coaches: SeatMapCoachDto[] = buildClassCoaches(
    trip._id.toString(),
    definition,
  ).map((coach) => ({
    code: coach.code,
    rows: coach.rows,
    columns: coach.columns,
    seats: coach.seats.map((seat) => ({
      seatId: seat.seatId,
      label: seat.label,
      row: seat.row,
      column: seat.column,
      ...seatStatus(seat, activeSeatByKey, now),
    })),
  }));

  return {
    tripId: trip._id.toString(),
    classCode: definition.classCode,
    className: definition.name,
    farePoisha: fareForClass(trip.durationMinutes, definition),
    coaches,
    updatedAt: now.toISOString(),
  };
}

/** Used by the booking service to price a seat list from the trip snapshot. */
export function classDefinitionForBooking(
  classCode: string,
  durationMinutes: number,
): { definition: TripClassDefinition; farePoisha: number } {
  const definition = findTripClass(classCode);
  if (!definition) {
    throw new AppError("VALIDATION_ERROR", "Request validation failed.", {
      details: [{ path: "classCode", message: "Choose a known travel class." }],
    });
  }

  return { definition, farePoisha: fareForClass(durationMinutes, definition) };
}

export function isTripBookable(
  trip: Pick<TripDocument, "status" | "departureAt" | "serviceDate">,
  trainActive: boolean,
  now: Date,
): boolean {
  return (
    toTripStatus(trip.status) === "SCHEDULED" &&
    trainActive &&
    now.getTime() < bookingCutoffFor(trip.departureAt).getTime() &&
    isDateWithinHorizon(trip.serviceDate, now)
  );
}
