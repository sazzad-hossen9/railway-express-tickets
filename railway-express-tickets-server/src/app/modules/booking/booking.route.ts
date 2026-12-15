import { Router } from "express";

import { requireAuth, requireTrustedOrigin } from "../../middlewares/auth.ts";
import { validateRequest } from "../../middlewares/validateRequest.ts";
import bookingController from "./booking.controller.ts";
import {
  bookingIdParamsSchema,
  cancelBookingSchema,
  createBookingSchema,
  listBookingsQuerySchema,
} from "./booking.validation.ts";

/**
 * Passenger booking routes (API_SPECIFICATION.md §3.2–§3.6). Every request needs a
 * session; ownership is enforced in the service and foreign ids answer 404.
 */
export const bookingRouter = Router();

bookingRouter.use(requireAuth, requireTrustedOrigin);

bookingRouter.get(
  "/",
  validateRequest({ query: listBookingsQuerySchema }),
  bookingController.list,
);

bookingRouter.post(
  "/",
  validateRequest({ body: createBookingSchema }),
  bookingController.create,
);

bookingRouter.get(
  "/:id",
  validateRequest({ params: bookingIdParamsSchema }),
  bookingController.getOne,
);

bookingRouter.post(
  "/:id/cancel",
  validateRequest({ params: bookingIdParamsSchema, body: cancelBookingSchema }),
  bookingController.cancel,
);
