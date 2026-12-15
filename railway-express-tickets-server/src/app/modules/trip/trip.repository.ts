import { Types } from "mongoose";

import { TripModel, type Trip, type TripDocument } from "./trip.model.ts";

export interface CreateTripInput {
  trainId: Types.ObjectId;
  trainCode: string;
  trainName: string;
  fromStation: string;
  toStation: string;
  durationMinutes: number;
  serviceDate: string;
  departureAt: Date;
  arrivalAt: Date;
}

export async function findTripById(id: string): Promise<TripDocument | null> {
  if (!Types.ObjectId.isValid(id)) return null;
  return TripModel.findById(id).exec();
}

export async function findTripByTrainAndDate(
  trainId: Types.ObjectId,
  serviceDate: string,
): Promise<TripDocument | null> {
  return TripModel.findOne({ trainId, serviceDate }).exec();
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

/**
 * Lazy trip creation (ADR-028). The insert is conditional, so concurrent first reads
 * converge on one document instead of creating duplicates; `$setOnInsert` also keeps
 * the route snapshot from ever being rewritten by a later request.
 */
export async function findOrCreateTrip(input: CreateTripInput): Promise<TripDocument> {
  const update: Partial<Trip> = {
    trainCode: input.trainCode,
    trainName: input.trainName,
    fromStation: input.fromStation,
    toStation: input.toStation,
    durationMinutes: input.durationMinutes,
    departureAt: input.departureAt,
    arrivalAt: input.arrivalAt,
    status: "SCHEDULED",
  };

  try {
    const doc = await TripModel.findOneAndUpdate(
      { trainId: input.trainId, serviceDate: input.serviceDate },
      { $setOnInsert: update },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    ).exec();

    if (!doc) throw new Error("Trip upsert returned no document");
    return doc;
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;

    // Another request inserted the same (train, date) between our read and upsert.
    const existing = await findTripByTrainAndDate(input.trainId, input.serviceDate);
    if (!existing) throw error;
    return existing;
  }
}
