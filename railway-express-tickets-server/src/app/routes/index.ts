import { Router } from "express";
import { trainRouter } from "../modules/train/train.route.ts";
import { publicTrainRouter } from "../modules/train/train.public.route.ts";
import { publicTripRouter } from "../modules/trip/trip.public.route.ts";
import { bookingRouter } from "../modules/booking/booking.route.ts";
import { availabilityRouter } from "../modules/availability/availability.route.ts";
import { paymentsRouter } from "../modules/payments/payment.route.ts";
import { userRouter } from "../modules/user/user.route.ts";

const router = Router();
router.use("/payments", paymentsRouter);
router.use("/admin/trains", trainRouter);
router.use("/trains", publicTrainRouter);
router.use("/trips", publicTripRouter);
router.use("/bookings", bookingRouter);
router.use("/availability", availabilityRouter);
router.use("/", userRouter);
export default router;
