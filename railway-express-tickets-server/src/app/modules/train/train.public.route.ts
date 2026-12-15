import { Router } from "express";

import { validateRequest } from "../../middlewares/validateRequest.ts";
import publicTrainController from "./train.public.controller.ts";
import { searchTrainsQuerySchema } from "./train.validation.ts";

/**
 * Public, unauthenticated catalogue reads (ADR-027). Kept separate from the
 * `/admin/trains` router so adding an auth guard there can never lock out guests.
 */
export const publicTrainRouter = Router();

publicTrainRouter.get(
  "/search",
  validateRequest({ query: searchTrainsQuerySchema }),
  publicTrainController.search,
);

publicTrainRouter.get("/stations", publicTrainController.stations);
