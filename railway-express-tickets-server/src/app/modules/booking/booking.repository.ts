import { Types, type QueryFilter, type mongo } from "mongoose";

import {
  BookingModel,
  BookingSeatModel,
  type Booking,
  type BookingDocument,
  type BookingSeat,
  type BookingSeatDocument,
  type BookingStatus,
} from "./booking.model.ts";

type ClientSession = mongo.ClientSession;

/** Repository layer: only this file touches the booking models. */

export interface BookingListFilter {
  statuses?: BookingStatus[];
  limit: number;
  after?: { createdAt: Date; id: Types.ObjectId };
}

export async function createBooking(
  data: Partial<Booking>,
  session: ClientSession,
): Promise<BookingDocument> {
  const doc = new BookingModel(data);
  await doc.save({ session });
  return doc;
}

export async function createBookingSeats(
  data: Partial<BookingSeat>[],
  session: ClientSession,
): Promise<void> {
  await BookingSeatModel.insertMany(data, { session, ordered: true });
}

export async function findBookingById(id: string): Promise<BookingDocument | null> {
  if (!Types.ObjectId.isValid(id)) return null;
  return BookingModel.findById(id).exec();
}

export async function findBookingByIdForUser(
  id: string,
  userId: string,
): Promise<BookingDocument | null> {
  if (!Types.ObjectId.isValid(id)) return null;
  return BookingModel.findOne({ _id: id, userId }).exec();
}

export async function findBookingByIdempotencyKey(
  userId: string,
  idempotencyKey: string,
): Promise<BookingDocument | null> {
  return BookingModel.findOne({ userId, idempotencyKey }).exec();
}

export async function listBookingsForUser(
  userId: string,
  filter: BookingListFilter,
): Promise<BookingDocument[]> {
  const query: QueryFilter<Booking> = { userId };

  if (filter.statuses && filter.statuses.length > 0) {
    query.status = { $in: filter.statuses };
  }

  if (filter.after) {
    query.$or = [
      { createdAt: { $lt: filter.after.createdAt } },
      { createdAt: filter.after.createdAt, _id: { $lt: filter.after.id } },
    ];
  }

  return BookingModel.find(query)
    .sort({ createdAt: -1, _id: -1 })
    .limit(filter.limit + 1)
    .exec();
}

export async function countPendingBookingsForUser(
  userId: string,
  now: Date,
): Promise<number> {
  return BookingModel.countDocuments({
    userId,
    status: "PENDING_PAYMENT",
    expiresAt: { $gt: now },
  }).exec();
}

export async function findActiveSeatsForTrip(
  tripId: Types.ObjectId,
): Promise<BookingSeatDocument[]> {
  return BookingSeatModel.find({ tripId, active: true }).exec();
}

export async function findSeatOwners(
  bookingIds: Types.ObjectId[],
): Promise<Map<string, Pick<Booking, "status" | "expiresAt">>> {
  if (bookingIds.length === 0) return new Map();

  const docs = await BookingModel.find({ _id: { $in: bookingIds } })
    .select({ status: 1, expiresAt: 1 })
    .exec();

  return new Map(
    docs.map((doc) => [doc._id.toString(), { status: doc.status, expiresAt: doc.expiresAt }]),
  );
}

export async function findConflictingSeatIds(
  tripId: Types.ObjectId,
  seatIds: string[],
): Promise<string[]> {
  if (seatIds.length === 0) return [];

  const rows = await BookingSeatModel.find({
    tripId,
    seatId: { $in: seatIds },
    active: true,
  })
    .select({ seatId: 1 })
    .exec();

  return rows.map((row) => row.seatId);
}

/**
 * Lazily expires pending bookings whose payment window has closed and frees their
 * seats. It runs on reads and creates instead of a background sweeper, so no seat is
 * ever held by a booking the client can no longer pay for. Scoped to one trip when
 * the caller is rendering a seat map.
 */
export async function releaseExpiredBookings(
  now: Date,
  tripId?: Types.ObjectId,
): Promise<number> {
  const filter: QueryFilter<Booking> = {
    status: "PENDING_PAYMENT",
    expiresAt: { $lte: now },
  };
  if (tripId) filter.tripId = tripId;

  const candidates = await BookingModel.find(filter)
    .select({ _id: 1 })
    .limit(200)
    .exec();

  let released = 0;
  for (const candidate of candidates) {
    const expired = await BookingModel.findOneAndUpdate(
      { _id: candidate._id, status: "PENDING_PAYMENT", expiresAt: { $lte: now } },
      { $set: { status: "EXPIRED" } },
      { new: true },
    ).exec();

    if (!expired) continue;

    await BookingSeatModel.updateMany(
      { bookingId: expired._id, active: true },
      { $set: { active: false, releasedAt: now } },
    ).exec();
    released += 1;
  }

  return released;
}

export async function cancelPendingBooking(
  id: string,
  userId: string,
  reason: string | null,
  now: Date,
  session: ClientSession,
): Promise<BookingDocument | null> {
  return BookingModel.findOneAndUpdate(
    { _id: id, userId, status: "PENDING_PAYMENT" },
    {
      $set: {
        status: "CANCELLED",
        cancelledAt: now,
        cancelledBy: userId,
        cancellationReason: reason,
        refundEligible: false,
      },
    },
    { new: true, session },
  ).exec();
}

export async function releaseSeatsForBooking(
  bookingId: Types.ObjectId,
  now: Date,
  session: ClientSession,
): Promise<void> {
  await BookingSeatModel.updateMany(
    { bookingId, active: true },
    { $set: { active: false, releasedAt: now } },
    { session },
  ).exec();
}
