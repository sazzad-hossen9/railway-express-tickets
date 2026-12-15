import { Types, type QueryFilter } from "mongoose";

import { TrainModel, type Train, type TrainDocument } from "./train.model.ts";

export interface TrainListFilter {
  limit: number;
  active?: boolean;
  /** Restricts to one creator for `counter_staff`; omitted for admins. */
  createdBy?: Types.ObjectId;
  search?: string;
  after?: { createdAt: Date; id: Types.ObjectId };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function listTrains(filter: TrainListFilter): Promise<TrainDocument[]> {
  const query: QueryFilter<Train> = {};

  if (filter.active !== undefined) query.active = filter.active;
  if (filter.createdBy) query.createdBy = filter.createdBy;
  if (filter.search) {
    const pattern = escapeRegex(filter.search);
    query.$or = [
      { code: { $regex: `^${pattern}`, $options: "i" } },
      { name: { $regex: pattern, $options: "i" } },
      { fromStation: { $regex: pattern, $options: "i" } },
      { toStation: { $regex: pattern, $options: "i" } },
    ];
  }

  if (filter.after) {
    // Keyset pagination over the same (createdAt desc, _id desc) order as the sort.
    const cursorCondition: QueryFilter<Train> = {
      $or: [
        { createdAt: { $lt: filter.after.createdAt } },
        { createdAt: filter.after.createdAt, _id: { $lt: filter.after.id } },
      ],
    };

    if (query.$or) {
      // Both the search clause and the cursor clause must hold.
      const searchClause = query.$or;
      delete query.$or;
      query.$and = [{ $or: searchClause }, cursorCondition];
    } else {
      query.$or = cursorCondition.$or;
    }
  }

  // Fetch one extra row so the service can tell whether another page exists.
  return TrainModel.find(query).sort({ createdAt: -1, _id: -1 }).limit(filter.limit + 1).exec();
}

export interface PublicTrainFilter {
  from?: string;
  to?: string;
  sort: "duration" | "code";
  limit: number;
}

export interface StationFacetRow {
  name: string;
  trainCount: number;
}

/**
 * Active trains that have the full service summary. Legacy rows with null route
 * fields cannot answer a route search and stay out of the public endpoint (ADR-027).
 */
export async function searchPublicTrains(
  filter: PublicTrainFilter,
): Promise<TrainDocument[]> {
  const query: QueryFilter<Train> = {
    active: true,
    fromStation: { $ne: null },
    toStation: { $ne: null },
    durationMinutes: { $ne: null },
  };

  // Anchored, escaped exact match keeps user input literal (no regex injection).
  if (filter.from) {
    query.fromStation = {
      $regex: `^${escapeRegex(filter.from)}$`,
      $options: "i",
    };
  }
  if (filter.to) {
    query.toStation = {
      $regex: `^${escapeRegex(filter.to)}$`,
      $options: "i",
    };
  }

  const sort: Record<string, 1> =
    filter.sort === "code" ? { code: 1 } : { durationMinutes: 1, code: 1 };

  return TrainModel.find(query).sort(sort).limit(filter.limit).exec();
}

export async function listStationFacets(): Promise<StationFacetRow[]> {
  const rows = await TrainModel.aggregate<{
    _id: string;
    name: string;
    trainCount: number;
  }>([
    {
      $match: {
        active: true,
        fromStation: { $type: "string" },
        toStation: { $type: "string" },
      },
    },
    { $project: { stations: ["$fromStation", "$toStation"] } },
    { $unwind: "$stations" },
    { $match: { stations: { $type: "string", $ne: "" } } },
    {
      $group: {
        _id: { $toLower: "$stations" },
        name: { $first: "$stations" },
        trainCount: { $sum: 1 },
      },
    },
  ]).exec();

  return rows
    .map((row) => ({ name: row.name, trainCount: row.trainCount }))
    .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}

export async function findTrainById(id: string): Promise<TrainDocument | null> {
  return TrainModel.findById(id).exec();
}

export async function findTrainByCode(
  code: string,
  excludeId?: string,
): Promise<TrainDocument | null> {
  const query: QueryFilter<Train> = { code };
  if (excludeId) query._id = { $ne: new Types.ObjectId(excludeId) };
  return TrainModel.findOne(query).exec();
}

export async function createTrain(data: Partial<Train>): Promise<TrainDocument> {
  return TrainModel.create(data);
}

export async function updateTrainById(
  id: string,
  set: Partial<Train>,
): Promise<TrainDocument | null> {
  return TrainModel.findByIdAndUpdate(
    id,
    { $set: set },
    { new: true, runValidators: true },
  ).exec();
}

