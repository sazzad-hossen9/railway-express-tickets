import { Schema, model, type HydratedDocument, type Types } from "mongoose";

import type { TripStatus } from "./trip.interface.ts";

/**
 * A dated run of a catalogue train (DATABASE_DESIGN.md §3.7, provisional per ADR-028).
 *
 * The full design links a trip to a schedule and a route. Neither exists yet, so the
 * train's service summary is snapshotted here and the departure is provisionally
 * 08:00 Asia/Dhaka. The snapshot means a later train edit cannot rewrite the route of
 * a trip people have already booked.
 */
export interface Trip {
  trainId: Types.ObjectId;
  trainCode: string;
  trainName: string;
  fromStation: string;
  toStation: string;
  durationMinutes: number;
  /** `YYYY-MM-DD` in Asia/Dhaka. */
  serviceDate: string;
  departureAt: Date;
  arrivalAt: Date;
  status: TripStatus;
  createdAt: Date;
  updatedAt: Date;
}

export type TripDocument = HydratedDocument<Trip>;

const tripSchema = new Schema<Trip>(
  {
    trainId: { type: Schema.Types.ObjectId, required: true },
    trainCode: { type: String, required: true, trim: true },
    trainName: { type: String, required: true, trim: true },
    fromStation: { type: String, required: true, trim: true },
    toStation: { type: String, required: true, trim: true },
    durationMinutes: { type: Number, required: true, min: 1, max: 2880 },
    serviceDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    departureAt: { type: Date, required: true },
    arrivalAt: { type: Date, required: true },
    status: {
      type: String,
      required: true,
      enum: ["SCHEDULED", "DEPARTED", "CANCELLED", "COMPLETED"],
      default: "SCHEDULED",
    },
  },
  { collection: "trips", timestamps: true, versionKey: false },
);

// One trip per train per service date. The unique index is also what makes the lazy
// upsert idempotent when two requests race on the same date.
tripSchema.index(
  { trainId: 1, serviceDate: 1 },
  { unique: true, name: "uniq_train_service" },
);
tripSchema.index({ departureAt: 1, status: 1 }, { name: "by_departure_status" });
tripSchema.index({ status: 1, serviceDate: 1 }, { name: "by_status_date" });

export const TripModel = model<Trip>("Trip", tripSchema);
