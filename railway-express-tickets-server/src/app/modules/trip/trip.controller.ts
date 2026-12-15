import type { Request, Response } from "express";

import * as tripService from "./trip.service.ts";
import type { SeatMapQuery, TripLookupQuery } from "./trip.interface.ts";

interface ValidatedInput {
  params?: unknown;
  query?: unknown;
}

function validated(res: Response): ValidatedInput {
  return (res.locals.validated ?? {}) as ValidatedInput;
}

/**
 * Public trip reads. Availability changes as bookings expire and are created, so the
 * response is revalidated rather than cached like the catalogue search (ADR-028).
 */
const getForTrain = async (_req: Request, res: Response): Promise<void> => {
  const query = validated(res).query as TripLookupQuery;
  const trip = await tripService.getOrCreateTripForTrain(query);

  res.setHeader("Cache-Control", "no-cache");
  res.status(200).json({ data: trip });
};

const getOne = async (_req: Request, res: Response): Promise<void> => {
  const params = validated(res).params as { tripId: string };
  const trip = await tripService.getTripById(params.tripId);

  res.setHeader("Cache-Control", "no-cache");
  res.status(200).json({ data: trip });
};

const getSeatMap = async (_req: Request, res: Response): Promise<void> => {
  const params = validated(res).params as { tripId: string };
  const query = validated(res).query as SeatMapQuery;
  const seatMap = await tripService.getSeatMap(params.tripId, query);

  res.setHeader("Cache-Control", "no-cache");
  res.status(200).json({ data: seatMap });
};

export default { getForTrain, getOne, getSeatMap };
