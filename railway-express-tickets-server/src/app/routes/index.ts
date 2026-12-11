import { Router } from "express";
import { trainRouter } from "../modules/train/train.route.ts";
import { availabilityRouter } from "../modules/availability/availability.route.ts";

const router = Router();
router.use("/trains", trainRouter);
router.use("/availability", availabilityRouter);
export default router
