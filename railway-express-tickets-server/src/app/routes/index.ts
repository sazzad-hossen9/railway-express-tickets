import { Router } from "express";
import { trainRouter } from "../modules/train/train.route.ts";
import { availabilityRouter } from "../modules/availability/availability.route.ts";
import { paymentsRouter } from "../modules/payments/payment.route.ts";

const router = Router();
router.use('/payments',paymentsRouter)
router.use("/trains", trainRouter);
router.use("/availability", availabilityRouter);
export default router
