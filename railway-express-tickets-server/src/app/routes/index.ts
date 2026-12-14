import { Router } from "express";
import { trainRouter } from "../modules/train/train.route.ts";
import { availabilityRouter } from "../modules/availability/availability.route.ts";
import { paymentsRouter } from "../modules/payments/payment.route.ts";
import { userRouter } from "../modules/user/user.route.ts";

const router = Router();
router.use("/payments", paymentsRouter);
router.use("/admin/trains", trainRouter);
router.use("/availability", availabilityRouter);
router.use("/", userRouter);
export default router;
