import { Router } from "express";

import { requireAuth, requireRole, requireTrustedOrigin } from "../../middlewares/auth.ts";
import { validateRequest } from "../../middlewares/validateRequest.ts";
import trainController from "./train.controller.ts";
import {
  createTrainSchema,
  listTrainsQuerySchema,
  trainIdParamsSchema,
  updateTrainSchema,
} from "./train.validation.ts";

export const trainRouter = Router();

// Every train endpoint is authenticated and limited to operators and admins.
// Ownership (staff may only touch their own trains) is enforced in the service.
trainRouter.use(requireAuth, requireTrustedOrigin, requireRole("admin", "counter_staff"));

trainRouter.get(
  "/",
  validateRequest({ query: listTrainsQuerySchema }),
  trainController.list,
);

trainRouter.post(
  "/",
  validateRequest({ body: createTrainSchema }),
  trainController.create,
);

trainRouter.get(
  "/:id",
  validateRequest({ params: trainIdParamsSchema }),
  trainController.getOne,
);

trainRouter.patch(
  "/:id",
  validateRequest({ params: trainIdParamsSchema, body: updateTrainSchema }),
  trainController.update,
);

trainRouter.delete(
  "/:id",
  validateRequest({ params: trainIdParamsSchema }),
  trainController.remove,
);
