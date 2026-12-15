import { Types } from "mongoose";

import { AppError } from "../../errors/AppError.ts";
import type { AuthContext } from "../../middlewares/auth.ts";
import { decodeCursor, encodeCursor } from "../../utils/cursor.ts";
import { recordAudit } from "../audit/audit.service.ts";
import { toRole } from "../user/user.service.ts";
import type {
  CreateTrainInput,
  ListTrainsQuery,
  PublicTrainDto,
  SearchTrainsQuery,
  TrainDto,
  TrainListResult,
  TrainStationDto,
  UpdateTrainInput,
} from "./train.interface.ts";
import type { Train, TrainDocument } from "./train.model.ts";
import * as trainRepository from "./train.repository.ts";

/**
 * Train catalogue rules.
 *
 * - `admin` may read and manage every train.
 * - `counter_staff` may create trains and then read, edit or delete only the trains
 *   whose `createdBy` is their own user id. A train outside that scope answers `404`,
 *   the same as a missing one, so ownership is not disclosed (SECURITY.md §4).
 * - `passenger` has no train access; the route middleware rejects it with `403`.
 *
 * The route middleware already checked the role; the ownership filter is applied
 * here in the service layer because it depends on the loaded record (or on the
 * listing query's creator filter).
 */

function toObjectId(value: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(value)) {
    // Better Auth's Mongo adapter stores user ids as ObjectId hex strings (OD-2).
    throw new AppError("INTERNAL_ERROR", "Something went wrong. Please try again.");
  }
  return new Types.ObjectId(value);
}

function trainNotFound(): AppError {
  return new AppError("NOT_FOUND", "Train not found.");
}

function duplicateCodeError(code: string): AppError {
  return new AppError("STATE_CONFLICT", `Train code "${code}" is already in use.`, {
    details: { field: "code" },
  });
}

function sameStationError(): AppError {
  return new AppError("VALIDATION_ERROR", "Request validation failed.", {
    details: [{ path: "toStation", message: "From and To stations must be different." }],
  });
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

function toTrainDto(doc: TrainDocument): TrainDto {
  // Legacy records predate timestamps and creators; derive the creation instant from
  // the ObjectId and leave the creator null so the admin can still manage them.
  const createdAt = doc.createdAt ?? doc._id.getTimestamp();
  const createdAtDate = createdAt instanceof Date ? createdAt : new Date(createdAt);
  const updatedAtRaw = doc.updatedAt ?? createdAtDate;
  const updatedAtDate = updatedAtRaw instanceof Date ? updatedAtRaw : new Date(updatedAtRaw);
  const creatorId = doc.createdBy ? doc.createdBy.toString() : null;

  return {
    id: doc._id.toString(),
    code: doc.code,
    name: doc.name,
    fromStation: doc.fromStation ?? null,
    toStation: doc.toStation ?? null,
    durationMinutes:
      typeof doc.durationMinutes === "number" && Number.isFinite(doc.durationMinutes)
        ? doc.durationMinutes
        : null,
    active: Boolean(doc.active),
    createdBy: creatorId
      ? {
          id: creatorId,
          name: doc.createdByName ?? "",
          email: doc.createdByEmail ?? "",
          role: toRole(doc.createdByRole),
        }
      : null,
    createdAt: createdAtDate.toISOString(),
    updatedAt: updatedAtDate.toISOString(),
  };
}

/** Hard cap for the public search payload (BUSINESS_LOGIC.md §12 search cap). */
const PUBLIC_SEARCH_LIMIT = 50;

function toPublicTrainDto(doc: TrainDocument): PublicTrainDto | null {
  if (
    typeof doc.fromStation !== "string" ||
    typeof doc.toStation !== "string" ||
    typeof doc.durationMinutes !== "number"
  ) {
    return null;
  }

  return {
    id: doc._id.toString(),
    code: doc.code,
    name: doc.name,
    fromStation: doc.fromStation,
    toStation: doc.toStation,
    durationMinutes: doc.durationMinutes,
  };
}

/**
 * Interim public search over the train service summary (ADR-027). No auth, no
 * ownership scope: only active trains with a complete route summary are visible.
 */
export async function searchPublicTrains(
  query: SearchTrainsQuery,
): Promise<PublicTrainDto[]> {
  const docs = await trainRepository.searchPublicTrains({
    from: query.from,
    to: query.to,
    sort: query.sort,
    limit: PUBLIC_SEARCH_LIMIT,
  });

  return docs
    .map(toPublicTrainDto)
    .filter((item): item is PublicTrainDto => item !== null);
}

export async function listPublicStations(): Promise<TrainStationDto[]> {
  return trainRepository.listStationFacets();
}

function canManage(actor: AuthContext, doc: TrainDocument): boolean {
  if (actor.role === "admin") return true;
  return doc.createdBy !== null && doc.createdBy !== undefined && doc.createdBy.toString() === actor.userId;
}

export async function listTrains(
  actor: AuthContext,
  query: ListTrainsQuery,
): Promise<TrainListResult> {
  const after = query.cursor ? decodeCursor(query.cursor) : undefined;
  const search = query.q?.trim() || undefined;

  const docs = await trainRepository.listTrains({
    limit: query.limit,
    active: query.active,
    search,
    after,
    createdBy: actor.role === "admin" ? undefined : toObjectId(actor.userId),
  });

  const hasMore = docs.length > query.limit;
  const page = hasMore ? docs.slice(0, query.limit) : docs;
  const last = page.at(-1);
  const lastCreatedAt = last ? (last.createdAt ?? last._id.getTimestamp()) : null;

  return {
    items: page.map(toTrainDto),
    hasMore,
    nextCursor:
      hasMore && last && lastCreatedAt
        ? encodeCursor(
            lastCreatedAt instanceof Date ? lastCreatedAt : new Date(lastCreatedAt),
            last._id.toString(),
          )
        : null,
  };
}

export async function getTrain(actor: AuthContext, id: string): Promise<TrainDto> {
  const doc = await trainRepository.findTrainById(id);
  if (!doc || !canManage(actor, doc)) throw trainNotFound();
  return toTrainDto(doc);
}

export async function createTrain(
  actor: AuthContext,
  input: CreateTrainInput,
  requestId: string,
): Promise<TrainDto> {
  const existing = await trainRepository.findTrainByCode(input.code);
  if (existing) throw duplicateCodeError(input.code);

  let doc: TrainDocument;
  try {
    doc = await trainRepository.createTrain({
      code: input.code,
      name: input.name,
      fromStation: input.fromStation,
      toStation: input.toStation,
      durationMinutes: input.durationMinutes,
      active: input.active,
      createdBy: toObjectId(actor.userId),
      createdByName: actor.name,
      createdByEmail: actor.email,
      createdByRole: actor.role,
      updatedBy: null,
      updatedByName: null,
    });
  } catch (error) {
    // The unique index is the real guard against two simultaneous creates.
    if (isDuplicateKeyError(error)) throw duplicateCodeError(input.code);
    throw error;
  }

  await recordAudit({
    actor,
    action: "train.create",
    entityType: "train",
    entityId: doc._id.toString(),
    requestId,
    after: {
      code: doc.code,
      name: doc.name,
      fromStation: doc.fromStation,
      toStation: doc.toStation,
      durationMinutes: doc.durationMinutes,
      active: doc.active,
    },
  });

  return toTrainDto(doc);
}

export async function updateTrain(
  actor: AuthContext,
  id: string,
  input: UpdateTrainInput,
  requestId: string,
): Promise<TrainDto> {
  const doc = await trainRepository.findTrainById(id);
  if (!doc || !canManage(actor, doc)) throw trainNotFound();

  const before = {
    code: doc.code,
    name: doc.name,
    fromStation: doc.fromStation,
    toStation: doc.toStation,
    durationMinutes: doc.durationMinutes,
    active: doc.active,
  };
  const set: Partial<Train> = {};

  if (input.code !== undefined) set.code = input.code;
  if (input.name !== undefined) set.name = input.name;
  if (input.fromStation !== undefined) set.fromStation = input.fromStation;
  if (input.toStation !== undefined) set.toStation = input.toStation;
  if (input.durationMinutes !== undefined) set.durationMinutes = input.durationMinutes;
  if (input.active !== undefined) set.active = input.active;

  // A partial update can still collide with the stored value of the other station.
  const nextFrom = input.fromStation ?? doc.fromStation ?? undefined;
  const nextTo = input.toStation ?? doc.toStation ?? undefined;
  if (
    nextFrom &&
    nextTo &&
    nextFrom.trim().toLowerCase() === nextTo.trim().toLowerCase()
  ) {
    throw sameStationError();
  }

  if (input.code !== undefined && input.code !== doc.code) {
    const clash = await trainRepository.findTrainByCode(input.code, id);
    if (clash) throw duplicateCodeError(input.code);
  }

  set.updatedBy = toObjectId(actor.userId);
  set.updatedByName = actor.name;

  let updated: TrainDocument | null;
  try {
    updated = await trainRepository.updateTrainById(id, set);
  } catch (error) {
    if (isDuplicateKeyError(error)) throw duplicateCodeError(input.code ?? "");
    throw error;
  }
  if (!updated) throw trainNotFound();

  await recordAudit({
    actor,
    action: "train.update",
    entityType: "train",
    entityId: id,
    requestId,
    before,
    after: {
      code: updated.code,
      name: updated.name,
      fromStation: updated.fromStation,
      toStation: updated.toStation,
      durationMinutes: updated.durationMinutes,
      active: updated.active,
    },
  });

  return toTrainDto(updated);
}

export async function deleteTrain(
  actor: AuthContext,
  id: string,
  requestId: string,
): Promise<TrainDto> {
  const doc = await trainRepository.findTrainById(id);
  if (!doc || !canManage(actor, doc)) throw trainNotFound();

  // DELETE is a soft-disable and stays idempotent: removing an already inactive
  // train succeeds without a second audit row.
  if (!doc.active) return toTrainDto(doc);

  const updated = await trainRepository.updateTrainById(id, {
    active: false,
    updatedBy: toObjectId(actor.userId),
    updatedByName: actor.name,
  });
  if (!updated) throw trainNotFound();

  await recordAudit({
    actor,
    action: "train.delete",
    entityType: "train",
    entityId: id,
    requestId,
    before: { active: true },
    after: { active: false },
  });

  return toTrainDto(updated);
}
