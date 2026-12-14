import type { Request, Response } from "express";

import { getAuthContext } from "../../middlewares/auth.ts";
import type {
  CreateTrainInput,
  ListTrainsQuery,
  UpdateTrainInput,
} from "./train.interface.ts";
import * as trainService from "./train.service.ts";

interface ValidatedInput {
  params?: unknown;
  query?: unknown;
  body?: unknown;
}

function validated(res: Response): ValidatedInput {
  return (res.locals.validated ?? {}) as ValidatedInput;
}

function requestIdOf(res: Response): string {
  return typeof res.locals.requestId === "string" ? res.locals.requestId : "unknown";
}

function trainIdFrom(res: Response): string {
  return (validated(res).params as { id: string }).id;
}

const list = async (req: Request, res: Response): Promise<void> => {
  const actor = getAuthContext(req);
  const query = validated(res).query as ListTrainsQuery;
  const result = await trainService.listTrains(actor, query);

  res.status(200).json({
    data: result.items,
    meta: { nextCursor: result.nextCursor, hasMore: result.hasMore },
  });
};

const getOne = async (req: Request, res: Response): Promise<void> => {
  const actor = getAuthContext(req);
  const train = await trainService.getTrain(actor, trainIdFrom(res));
  res.status(200).json({ data: train });
};

const create = async (req: Request, res: Response): Promise<void> => {
  const actor = getAuthContext(req);
  const body = validated(res).body as CreateTrainInput;
  const train = await trainService.createTrain(actor, body, requestIdOf(res));
  res.status(201).json({ data: train });
};

const update = async (req: Request, res: Response): Promise<void> => {
  const actor = getAuthContext(req);
  const body = validated(res).body as UpdateTrainInput;
  const train = await trainService.updateTrain(actor, trainIdFrom(res), body, requestIdOf(res));
  res.status(200).json({ data: train });
};

const remove = async (req: Request, res: Response): Promise<void> => {
  const actor = getAuthContext(req);
  const train = await trainService.deleteTrain(actor, trainIdFrom(res), requestIdOf(res));
  res.status(200).json({ data: train });
};

export default { list, getOne, create, update, remove };
