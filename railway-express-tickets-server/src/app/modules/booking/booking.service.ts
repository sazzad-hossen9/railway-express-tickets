import { createHash, randomInt } from "node:crypto";
import mongoose, { Types } from "mongoose";

import { AppError } from "../../errors/AppError.ts";
import type { AuthContext } from "../../middlewares/auth.ts";
import { decodeCursor, encodeCursor } from "../../utils/cursor.ts";
import { recordAudit } from "../audit/audit.service.ts";
import * as trainRepository from "../train/train.repository.ts";
import * as tripRepository from "../trip/trip.repository.ts";
import { isTripBookable } from "../trip/trip.service.ts";
import {
  buildClassCoaches,
  findTripClass,
  TRIP_CLASS_DEFINITIONS,
} from "../trip/trip.layout.ts";
import type {
  BookingDetailDto,
  BookingListQuery,
  BookingListResult,
  BookingSummaryDto,
  CancelBookingInput,
  CreateBookingInput,
} from "./booking.interface.ts";
import type { BookingDocument, BookingPassenger } from "./booking.model.ts";
import * as bookingRepository from "./booking.repository.ts";
import type { TripDocument } from "../trip/trip.model.ts";

/**
 * Booking rules.
 *
 * Creating a booking is the first server write and reserves seats for 10 minutes in
 * one transaction: the booking row and one `bookingseats` row per seat. The partial
 * unique index on `bookingseats {tripId, seatId} where active:true` is the final
 * double-booking guarantee; the pre-check only turns a race into a clean 409.
 *
 * Payment is not connected yet, so every created booking stays `PENDING_PAYMENT`
 * until its window closes or the passenger cancels.
 */

const PAYMENT_WINDOW_MS = 10 * 60_000;
const MAX_SEATS_PER_BOOKING = 6;
const MAX_UNPAID_BOOKINGS = 3;

/** Unambiguous alphabet: no O/0 or I/1, so a PNR can be read over the phone. */
const PNR_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const PNR_LENGTH = 10;

interface ResolvedSeat {
  seatId: string;
  label: string;
  coachCode: string;
  seatLabel: string;
  classCode: string;
  farePoisha: number;
}

function invalidInput(path: string, message: string): AppError {
  return new AppError("VALIDATION_ERROR", "Request validation failed.", {
    details: [{ path, message }],
  });
}

function bookingNotFound(): AppError {
  return new AppError("NOT_FOUND", "Booking not found.");
}

function stateConflict(
  message: string,
  details?: Record<string, unknown>,
): AppError {
  return new AppError("STATE_CONFLICT", message, details ? { details } : {});
}

function seatUnavailable(seatIds: string[], seatLabels: string[]): AppError {
  return new AppError(
    "SEAT_UNAVAILABLE",
    "Some of those seats were just taken. Choose different seats.",
    { details: { seatIds, seatLabels } },
  );
}

function isDuplicateKeyError(error: unknown): error is { code: number; keyPattern?: Record<string, unknown> } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

type DuplicateTarget = "seat" | "pnr" | "idempotency" | "unknown";

function duplicateTarget(error: unknown): DuplicateTarget {
  if (!isDuplicateKeyError(error)) return "unknown";
  const keys = Object.keys(error.keyPattern ?? {});
  if (keys.includes("seatId") || keys.includes("tripId")) return "seat";
  if (keys.includes("pnr")) return "pnr";
  if (keys.includes("idempotencyKey")) return "idempotency";
  return "unknown";
}

function generatePnr(): string {
  let value = "";
  for (let index = 0; index < PNR_LENGTH; index += 1) {
    value += PNR_ALPHABET[randomInt(0, PNR_ALPHABET.length)];
  }
  return value;
}

function fingerprintOf(input: CreateBookingInput): string {
  // Sorted by seat so a retry with the same seats in another order is still the same
  // request; anything else changing under one idempotency key is a mismatch.
  const payload = {
    tripId: input.tripId,
    passengers: [...input.passengers]
      .map((passenger) => ({
        seatId: passenger.seatId,
        name: passenger.name,
        age: passenger.age,
        gender: passenger.gender,
        idNumber: passenger.idNumber ?? null,
      }))
      .sort((left, right) => left.seatId.localeCompare(right.seatId)),
    contact: { email: input.contact.email, phone: input.contact.phone },
    expectedTotalPoisha: input.expectedTotalPoisha ?? null,
  };

  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function requireIdempotencyKey(value: string | undefined): string {
  const key = value?.trim();
  if (!key) {
    throw invalidInput(
      "Idempotency-Key",
      "Send an Idempotency-Key header so a retry cannot create a second booking.",
    );
  }
  if (!/^[A-Za-z0-9._:-]{8,100}$/.test(key)) {
    throw invalidInput(
      "Idempotency-Key",
      "Idempotency-Key must be 8–100 letters, digits, dots, dashes, underscores or colons.",
    );
  }
  return key;
}

/** Resolves every selected seat against the trip's deterministic layout. */
function resolveSeats(
  tripId: string,
  durationMinutes: number,
  seatIds: string[],
): Map<string, ResolvedSeat> {
  const byId = new Map<string, ResolvedSeat>();

  for (const definition of TRIP_CLASS_DEFINITIONS) {
    const farePoisha = Math.max(
      1000,
      Math.round((durationMinutes * definition.ratePerMinutePoisha) / 100) * 100,
    );

    for (const coach of buildClassCoaches(tripId, definition)) {
      for (const seat of coach.seats) {
        byId.set(seat.seatId, {
          seatId: seat.seatId,
          label: seat.label,
          coachCode: coach.code,
          seatLabel: `${coach.code}-${seat.label}`,
          classCode: definition.classCode,
          farePoisha,
        });
      }
    }
  }

  const resolved = new Map<string, ResolvedSeat>();
  for (const seatId of seatIds) {
    const seat = byId.get(seatId);
    if (!seat) {
      throw invalidInput(
        "passengers",
        "One or more seats are not part of this trip. Refresh the seat map and try again.",
      );
    }
    resolved.set(seatId, seat);
  }

  return resolved;
}

function toTripDto(doc: BookingDocument): BookingDetailDto["trip"] {
  return {
    trainCode: doc.tripSnapshot.trainCode,
    trainName: doc.tripSnapshot.trainName,
    fromName: doc.tripSnapshot.fromName,
    toName: doc.tripSnapshot.toName,
    serviceDate: doc.tripSnapshot.serviceDate,
    departureAt: doc.tripSnapshot.departureAt.toISOString(),
    arrivalAt: doc.tripSnapshot.arrivalAt.toISOString(),
    durationMinutes: doc.tripSnapshot.durationMinutes,
  };
}

function classNameOf(classCode: string): string {
  return findTripClass(classCode)?.name ?? classCode;
}

function toSummary(doc: BookingDocument): BookingSummaryDto {
  return {
    id: doc._id.toString(),
    pnr: doc.pnr,
    status: doc.status,
    trip: toTripDto(doc),
    classCode: doc.classCode,
    className: classNameOf(doc.classCode),
    seats: doc.passengers.map((passenger) => ({
      seatId: passenger.seatId,
      label: passenger.seatLabel,
      coachCode: passenger.coachCode,
    })),
    seatCount: doc.seatCount,
    totalAmountPoisha: doc.totalAmountPoisha,
    expiresAt: doc.expiresAt.toISOString(),
    createdAt: doc.createdAt.toISOString(),
  };
}

function toDetail(doc: BookingDocument): BookingDetailDto {
  return {
    ...toSummary(doc),
    passengers: doc.passengers.map((passenger) => ({
      name: passenger.name,
      age: passenger.age,
      gender: passenger.gender,
      seatLabel: passenger.seatLabel,
      farePoisha: passenger.farePoisha,
    })),
    contact: { email: doc.contact.email, phone: doc.contact.phone },
    confirmedAt: doc.confirmedAt ? doc.confirmedAt.toISOString() : null,
    cancelledAt: doc.cancelledAt ? doc.cancelledAt.toISOString() : null,
    cancellationReason: doc.cancellationReason,
    refundEligible: doc.refundEligible,
    refundReason: doc.refundReason,
  };
}

async function throwSeatConflict(
  tripId: Types.ObjectId,
  seats: ResolvedSeat[],
): Promise<never> {
  const conflicts = await bookingRepository.findConflictingSeatIds(
    tripId,
    seats.map((seat) => seat.seatId),
  );
  const labels = seats
    .filter((seat) => conflicts.includes(seat.seatId))
    .map((seat) => seat.seatLabel);

  throw seatUnavailable(conflicts, labels);
}

export interface CreateBookingResult {
  booking: BookingDetailDto;
  replayed: boolean;
}

interface PersistBookingInput {
  actorId: string;
  trip: TripDocument;
  classCode: string;
  passengers: BookingPassenger[];
  seats: ResolvedSeat[];
  expiresAt: Date;
  totalAmountPoisha: number;
  contact: { email: string; phone: string };
  idempotencyKey: string;
  fingerprint: string;
}

/**
 * One transaction for the booking row and every seat row. `withTransaction` retries
 * transient errors; a duplicate PNR is handled by the caller with a fresh reference.
 */
async function persistBooking(input: PersistBookingInput): Promise<BookingDocument> {
  const session = await mongoose.startSession();

  try {
    const booking = await session.withTransaction<BookingDocument>(async () => {
      const created = await bookingRepository.createBooking(
        {
          pnr: generatePnr(),
          userId: input.actorId,
          tripId: input.trip._id,
          classCode: input.classCode,
          tripSnapshot: {
            trainCode: input.trip.trainCode,
            trainName: input.trip.trainName,
            fromName: input.trip.fromStation,
            toName: input.trip.toStation,
            serviceDate: input.trip.serviceDate,
            departureAt: input.trip.departureAt,
            arrivalAt: input.trip.arrivalAt,
            durationMinutes: input.trip.durationMinutes,
          },
          passengers: input.passengers,
          seatCount: input.passengers.length,
          totalAmountPoisha: input.totalAmountPoisha,
          status: "PENDING_PAYMENT",
          expiresAt: input.expiresAt,
          confirmedAt: null,
          cancelledAt: null,
          cancelledBy: null,
          cancellationReason: null,
          refundEligible: false,
          refundReason: null,
          contact: input.contact,
          idempotencyKey: input.idempotencyKey,
          idempotencyFingerprint: input.fingerprint,
          schemaVersion: 1,
        },
        session,
      );

      await bookingRepository.createBookingSeats(
        input.seats.map((seat) => ({
          tripId: input.trip._id,
          seatId: seat.seatId,
          bookingId: created._id,
          userId: input.actorId,
          classCode: seat.classCode,
          seatLabel: seat.seatLabel,
          coachCode: seat.coachCode,
          active: true,
          releasedAt: null,
        })),
        session,
      );

      return created;
    });

    return booking;
  } finally {
    await session.endSession();
  }
}

export async function createBooking(
  actor: AuthContext,
  input: CreateBookingInput,
  rawIdempotencyKey: string | undefined,
  requestId: string,
  now: Date = new Date(),
): Promise<CreateBookingResult> {
  const idempotencyKey = requireIdempotencyKey(rawIdempotencyKey);
  const fingerprint = fingerprintOf(input);

  const replay = await bookingRepository.findBookingByIdempotencyKey(
    actor.userId,
    idempotencyKey,
  );
  if (replay) {
    if (replay.idempotencyFingerprint !== fingerprint) {
      throw new AppError(
        "IDEMPOTENCY_MISMATCH",
        "This Idempotency-Key was already used for a different booking request.",
      );
    }
    return { booking: toDetail(replay), replayed: true };
  }

  await bookingRepository.releaseExpiredBookings(now);

  const pending = await bookingRepository.countPendingBookingsForUser(actor.userId, now);
  if (pending >= MAX_UNPAID_BOOKINGS) {
    throw stateConflict(
      "You already have unpaid bookings. Cancel one before starting another.",
      { reason: "UNPAID_BOOKING_LIMIT", limit: MAX_UNPAID_BOOKINGS },
    );
  }

  const trip = await tripRepository.findTripById(input.tripId);
  if (!trip) throw new AppError("NOT_FOUND", "Trip not found.");

  const train = await trainRepository.findTrainById(trip.trainId.toString());
  if (!train?.active || !isTripBookable(trip, train.active, now)) {
    throw stateConflict("This trip is no longer open for booking.", {
      reason: "TRIP_NOT_BOOKABLE",
    });
  }

  if (input.passengers.length > MAX_SEATS_PER_BOOKING) {
    throw invalidInput("passengers", "You can book up to 6 seats at once.");
  }

  const seatIds = input.passengers.map((passenger) => passenger.seatId);
  const seatsById = resolveSeats(trip._id.toString(), trip.durationMinutes, seatIds);

  const classes = new Set([...seatsById.values()].map((seat) => seat.classCode));
  if (classes.size !== 1) {
    throw invalidInput("passengers", "Choose seats from a single travel class.");
  }

  const classCode = [...classes][0];
  const seats = seatIds.map((seatId) => {
    const seat = seatsById.get(seatId);
    if (!seat) throw invalidInput("passengers", "Choose a valid seat.");
    return seat;
  });

  const totalAmountPoisha = seats.reduce((sum, seat) => sum + seat.farePoisha, 0);

  if (
    input.expectedTotalPoisha !== undefined &&
    input.expectedTotalPoisha !== totalAmountPoisha
  ) {
    throw stateConflict("The fare changed. Review the new total before paying.", {
      reason: "PRICE_MISMATCH",
      totalAmountPoisha,
    });
  }

  const existingConflicts = await bookingRepository.findConflictingSeatIds(
    trip._id,
    seatIds,
  );
  if (existingConflicts.length > 0) {
    const labels = seats
      .filter((seat) => existingConflicts.includes(seat.seatId))
      .map((seat) => seat.seatLabel);
    throw seatUnavailable(existingConflicts, labels);
  }

  const cutoff = new Date(trip.departureAt.getTime() - 30 * 60_000);
  const expiresAt = new Date(Math.min(now.getTime() + PAYMENT_WINDOW_MS, cutoff.getTime()));
  if (expiresAt.getTime() <= now.getTime()) {
    throw stateConflict("This trip is no longer open for booking.", {
      reason: "TRIP_NOT_BOOKABLE",
    });
  }

  const passengers: BookingPassenger[] = input.passengers.map((passenger) => {
    const seat = seatsById.get(passenger.seatId);
    if (!seat) throw invalidInput("passengers", "Choose a valid seat.");

    return {
      name: passenger.name,
      age: passenger.age,
      gender: passenger.gender,
      ...(passenger.idNumber === undefined ? {} : { idNumber: passenger.idNumber }),
      seatId: seat.seatId,
      seatLabel: seat.seatLabel,
      coachCode: seat.coachCode,
      farePoisha: seat.farePoisha,
    };
  });

  let created: BookingDocument | null = null;
  let lastPnrError: unknown = null;

  for (let attempt = 0; attempt < 3 && !created; attempt += 1) {
    try {
      created = await persistBooking({
        actorId: actor.userId,
        trip,
        classCode,
        passengers,
        seats,
        expiresAt,
        totalAmountPoisha,
        contact: input.contact,
        idempotencyKey,
        fingerprint,
      });
    } catch (error) {
      const target = duplicateTarget(error);

      if (target === "pnr") {
        lastPnrError = error;
        continue;
      }

      if (target === "seat") {
        await throwSeatConflict(trip._id, seats);
      }

      if (target === "idempotency") {
        // Two identical requests raced. The winner's booking is the answer for both.
        const winner = await bookingRepository.findBookingByIdempotencyKey(
          actor.userId,
          idempotencyKey,
        );
        if (winner && winner.idempotencyFingerprint === fingerprint) {
          return { booking: toDetail(winner), replayed: true };
        }
      }

      throw error;
    }
  }

  if (!created) {
    throw new AppError(
      "INTERNAL_ERROR",
      "We could not allocate a booking reference. Please try again.",
      { cause: lastPnrError },
    );
  }

  await recordAudit({
    actor,
    action: "booking.create",
    entityType: "booking",
    entityId: created._id.toString(),
    requestId,
    after: {
      pnr: created.pnr,
      status: created.status,
      tripId: created.tripId.toString(),
      classCode: created.classCode,
      seatCount: created.seatCount,
      totalAmountPoisha: created.totalAmountPoisha,
    },
  });

  return { booking: toDetail(created), replayed: false };
}

export async function listBookings(
  actor: AuthContext,
  query: BookingListQuery,
  now: Date = new Date(),
): Promise<BookingListResult> {
  await bookingRepository.releaseExpiredBookings(now);

  const after = query.cursor ? decodeCursor(query.cursor) : undefined;
  const docs = await bookingRepository.listBookingsForUser(actor.userId, {
    statuses: query.statuses,
    limit: query.limit,
    after,
  });

  const hasMore = docs.length > query.limit;
  const page = hasMore ? docs.slice(0, query.limit) : docs;
  const last = page.at(-1);

  return {
    items: page.map(toSummary),
    hasMore,
    nextCursor:
      hasMore && last
        ? encodeCursor(last.createdAt, last._id.toString())
        : null,
  };
}

export async function getBooking(
  actor: AuthContext,
  id: string,
  now: Date = new Date(),
): Promise<BookingDetailDto> {
  // Staff and admins may look up any booking; a passenger only their own, and a
  // foreign id answers exactly like a missing one (SECURITY.md §4).
  const isStaffView = actor.role === "admin" || actor.role === "counter_staff";
  const doc = isStaffView
    ? await bookingRepository.findBookingById(id)
    : await bookingRepository.findBookingByIdForUser(id, actor.userId);

  if (!doc) throw bookingNotFound();

  if (doc.status === "PENDING_PAYMENT" && doc.expiresAt.getTime() <= now.getTime()) {
    await bookingRepository.releaseExpiredBookings(now, doc.tripId);
    const refreshed = isStaffView
      ? await bookingRepository.findBookingById(id)
      : await bookingRepository.findBookingByIdForUser(id, actor.userId);
    if (!refreshed) throw bookingNotFound();
    return toDetail(refreshed);
  }

  return toDetail(doc);
}

async function cancelInTransaction(
  id: string,
  userId: string,
  reason: string | null,
  now: Date,
): Promise<BookingDocument | null> {
  const session = await mongoose.startSession();

  try {
    return await session.withTransaction<BookingDocument | null>(async () => {
      const cancelled = await bookingRepository.cancelPendingBooking(
        id,
        userId,
        reason,
        now,
        session,
      );
      if (!cancelled) return null;

      await bookingRepository.releaseSeatsForBooking(cancelled._id, now, session);
      return cancelled;
    });
  } finally {
    await session.endSession();
  }
}

export async function cancelBooking(
  actor: AuthContext,
  id: string,
  input: CancelBookingInput,
  requestId: string,
  now: Date = new Date(),
): Promise<BookingDetailDto> {
  await bookingRepository.releaseExpiredBookings(now);

  const doc = await bookingRepository.findBookingByIdForUser(id, actor.userId);
  if (!doc) throw bookingNotFound();

  if (doc.status !== "PENDING_PAYMENT") {
    const message =
      doc.status === "EXPIRED"
        ? "This booking expired and its seats were released."
        : doc.status === "CANCELLED"
          ? "This booking is already cancelled."
          : "This booking can no longer be cancelled.";
    throw stateConflict(message, { status: doc.status });
  }

  const updated = await cancelInTransaction(
    id,
    actor.userId,
    input.reason ?? null,
    now,
  );

  if (!updated) {
    throw stateConflict("This booking changed while you cancelled it. Refresh and try again.");
  }

  await recordAudit({
    actor,
    action: "booking.cancel",
    entityType: "booking",
    entityId: updated._id.toString(),
    requestId,
    before: { status: "PENDING_PAYMENT" },
    after: { status: "CANCELLED", seatCount: updated.seatCount },
  });

  return toDetail(updated);
}
