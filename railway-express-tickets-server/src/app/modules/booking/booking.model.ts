import { Schema, model, type HydratedDocument, type Types } from "mongoose";

/**
 * Booking and seat-allocation models (DATABASE_DESIGN.md §3.10–§3.11).
 *
 * The only guarantee that a seat is never sold twice is the partial unique index on
 * `bookingseats {tripId, seatId} where active: true`, enforced inside a transaction
 * that also inserts the booking. No counter, cache or pre-check replaces it.
 */

export type BookingStatus =
  | "PENDING_PAYMENT"
  | "CONFIRMED"
  | "PAYMENT_EXCEPTION"
  | "EXPIRED"
  | "CANCELLED"
  | "REFUNDED";

export type Gender = "MALE" | "FEMALE" | "OTHER";

export type RefundReason = "PASSENGER_CANCEL" | "TRIP_CANCELLED" | "PAYMENT_EXCEPTION";

export interface BookingPassenger {
  name: string;
  age: number;
  gender: Gender;
  idNumber?: string;
  seatId: string;
  /** Coach-qualified label, e.g. `S1-1A`, matching the ticket contract. */
  seatLabel: string;
  coachCode: string;
  farePoisha: number;
}

export interface BookingTripSnapshot {
  trainCode: string;
  trainName: string;
  fromName: string;
  toName: string;
  serviceDate: string;
  departureAt: Date;
  arrivalAt: Date;
  durationMinutes: number;
}

export interface BookingContact {
  email: string;
  phone: string;
}

export interface Booking {
  pnr: string;
  userId: string;
  tripId: Types.ObjectId;
  classCode: string;
  tripSnapshot: BookingTripSnapshot;
  passengers: BookingPassenger[];
  seatCount: number;
  totalAmountPoisha: number;
  status: BookingStatus;
  expiresAt: Date;
  confirmedAt: Date | null;
  cancelledAt: Date | null;
  cancelledBy: string | null;
  cancellationReason: string | null;
  refundEligible: boolean;
  refundReason: RefundReason | null;
  contact: BookingContact;
  idempotencyKey: string;
  /** Hash of the request that owns the key, so a replay cannot change the payload. */
  idempotencyFingerprint: string;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

export type BookingDocument = HydratedDocument<Booking>;

const passengerSchema = new Schema<BookingPassenger>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    age: { type: Number, required: true, min: 1, max: 120 },
    gender: { type: String, required: true, enum: ["MALE", "FEMALE", "OTHER"] },
    idNumber: { type: String, default: undefined, trim: true, maxlength: 30 },
    seatId: { type: String, required: true },
    seatLabel: { type: String, required: true },
    coachCode: { type: String, required: true },
    farePoisha: { type: Number, required: true, min: 1000 },
  },
  { _id: false },
);

const tripSnapshotSchema = new Schema<BookingTripSnapshot>(
  {
    trainCode: { type: String, required: true },
    trainName: { type: String, required: true },
    fromName: { type: String, required: true },
    toName: { type: String, required: true },
    serviceDate: { type: String, required: true },
    departureAt: { type: Date, required: true },
    arrivalAt: { type: Date, required: true },
    durationMinutes: { type: Number, required: true },
  },
  { _id: false },
);

const contactSchema = new Schema<BookingContact>(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const bookingSchema = new Schema<Booking>(
  {
    pnr: { type: String, required: true, uppercase: true, trim: true },
    userId: { type: String, required: true },
    tripId: { type: Schema.Types.ObjectId, required: true },
    classCode: { type: String, required: true },
    tripSnapshot: { type: tripSnapshotSchema, required: true },
    passengers: { type: [passengerSchema], required: true },
    seatCount: { type: Number, required: true, min: 1, max: 6 },
    totalAmountPoisha: { type: Number, required: true, min: 1000 },
    status: {
      type: String,
      required: true,
      enum: [
        "PENDING_PAYMENT",
        "CONFIRMED",
        "PAYMENT_EXCEPTION",
        "EXPIRED",
        "CANCELLED",
        "REFUNDED",
      ],
      default: "PENDING_PAYMENT",
    },
    expiresAt: { type: Date, required: true },
    confirmedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    cancelledBy: { type: String, default: null },
    cancellationReason: { type: String, default: null, maxlength: 200 },
    refundEligible: { type: Boolean, required: true, default: false },
    refundReason: {
      type: String,
      default: null,
      enum: ["PASSENGER_CANCEL", "TRIP_CANCELLED", "PAYMENT_EXCEPTION"],
    },
    contact: { type: contactSchema, required: true },
    idempotencyKey: { type: String, required: true, maxlength: 100 },
    idempotencyFingerprint: { type: String, required: true },
    schemaVersion: { type: Number, required: true, default: 1 },
  },
  { collection: "bookings", timestamps: true, versionKey: false },
);

bookingSchema.index({ pnr: 1 }, { unique: true, name: "uniq_pnr" });
bookingSchema.index({ userId: 1, createdAt: -1 }, { name: "by_user_created" });
bookingSchema.index(
  { userId: 1, idempotencyKey: 1 },
  { unique: true, name: "uniq_user_idempotency" },
);
bookingSchema.index({ status: 1, expiresAt: 1 }, { name: "by_status_expiry" });
bookingSchema.index({ tripId: 1, status: 1 }, { name: "by_trip_status" });
bookingSchema.index(
  { "contact.email": 1, createdAt: -1 },
  { name: "by_contact_created" },
);

export const BookingModel = model<Booking>("Booking", bookingSchema);

export interface BookingSeat {
  tripId: Types.ObjectId;
  seatId: string;
  bookingId: Types.ObjectId;
  userId: string;
  classCode: string;
  /** Coach-qualified label, e.g. `S1-1A`. */
  seatLabel: string;
  coachCode: string;
  active: boolean;
  releasedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type BookingSeatDocument = HydratedDocument<BookingSeat>;

const bookingSeatSchema = new Schema<BookingSeat>(
  {
    tripId: { type: Schema.Types.ObjectId, required: true },
    seatId: { type: String, required: true },
    bookingId: { type: Schema.Types.ObjectId, required: true },
    userId: { type: String, required: true },
    classCode: { type: String, required: true },
    seatLabel: { type: String, required: true },
    coachCode: { type: String, required: true },
    active: { type: Boolean, required: true, default: true },
    releasedAt: { type: Date, default: null },
  },
  { collection: "bookingseats", timestamps: true, versionKey: false },
);

bookingSeatSchema.index(
  { tripId: 1, seatId: 1 },
  {
    unique: true,
    name: "uniq_trip_seat_active",
    partialFilterExpression: { active: true },
  },
);
bookingSeatSchema.index({ bookingId: 1 }, { name: "by_booking" });
bookingSeatSchema.index({ tripId: 1, active: 1 }, { name: "by_trip_active" });
bookingSeatSchema.index({ seatId: 1, createdAt: -1 }, { name: "by_seat_created" });

export const BookingSeatModel = model<BookingSeat>("BookingSeat", bookingSeatSchema);
