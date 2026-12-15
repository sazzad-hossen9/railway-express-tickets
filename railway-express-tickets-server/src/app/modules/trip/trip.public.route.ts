import { Router } from "express";

import { validateRequest } from "../../middlewares/validateRequest.ts";
import tripController from "./trip.controller.ts";
import {
  seatMapQuerySchema,
  tripIdParamsSchema,
  tripLookupQuerySchema,
} from "./trip.validation.ts";

/**
 * Public trip reads (ADR-028). Guests may inspect a trip and its seat map; creating a
 * booking is the authenticated write (see `/bookings`).
 */
export const publicTripRouter = Router();

publicTripRouter.get(
  "/",
  validateRequest({ query: tripLookupQuerySchema }),
  tripController.getForTrain,
);

publicTripRouter.get(
  "/:tripId/seat-map",
  validateRequest({ params: tripIdParamsSchema, query: seatMapQuerySchema }),
  tripController.getSeatMap,
);

publicTripRouter.get(
  "/:tripId",
  validateRequest({ params: tripIdParamsSchema }),
  tripController.getOne,
);
