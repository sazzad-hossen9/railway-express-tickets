import type { Request, Response } from "express";

import type { SearchTrainsQuery } from "./train.interface.ts";
import * as trainService from "./train.service.ts";

interface ValidatedInput {
  query?: unknown;
}

function validated(res: Response): ValidatedInput {
  return (res.locals.validated ?? {}) as ValidatedInput;
}

const search = async (_req: Request, res: Response): Promise<void> => {
  const query = validated(res).query as SearchTrainsQuery;
  const items = await trainService.searchPublicTrains(query);

  // Public catalogue read: short shared cache, revalidated in the background.
  res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=60");
  res.status(200).json({
    data: items,
    meta: { count: items.length, sort: query.sort, limit: 50 },
  });
};

const stations = async (_req: Request, res: Response): Promise<void> => {
  const items = await trainService.listPublicStations();

  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
  res.status(200).json({ data: items, meta: { count: items.length } });
};

export default { search, stations };
