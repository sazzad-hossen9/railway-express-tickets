import type { UserRole } from "../user/user.interface.ts";

/** Creator snapshot stored on the train so reads never join against auth data. */
export interface TrainCreatorDto {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

/** Shape returned by every `/api/v1/admin/trains` endpoint. */
export interface TrainDto {
  id: string;
  code: string;
  name: string;
  /** Null only on legacy rows created before the service summary was captured. */
  fromStation: string | null;
  toStation: string | null;
  /** Total journey time in whole minutes; null only on legacy rows. */
  durationMinutes: number | null;
  active: boolean;
  /** Null only for pre-ownership records created before trains tracked creators. */
  createdBy: TrainCreatorDto | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTrainInput {
  code: string;
  name: string;
  fromStation: string;
  toStation: string;
  durationMinutes: number;
  active: boolean;
}

export interface UpdateTrainInput {
  code?: string;
  name?: string;
  fromStation?: string;
  toStation?: string;
  durationMinutes?: number;
  active?: boolean;
}

export interface ListTrainsQuery {
  active?: boolean;
  q?: string;
  limit: number;
  cursor?: string;
}

export interface TrainListResult {
  items: TrainDto[];
  nextCursor: string | null;
  hasMore: boolean;
}

export type TrainSearchSort = "duration" | "code";

/**
 * Public search card (ADR-027). Deliberately excludes the creator snapshot, audit
 * timestamps and inactive rows so unauthenticated reads expose only catalogue data.
 */
export interface PublicTrainDto {
  id: string;
  code: string;
  name: string;
  fromStation: string;
  toStation: string;
  durationMinutes: number;
}

export interface SearchTrainsQuery {
  from?: string;
  to?: string;
  sort: TrainSearchSort;
}

export interface TrainStationDto {
  name: string;
  trainCount: number;
}
