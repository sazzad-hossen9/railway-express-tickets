import { Router } from "express";
import paymentController from "./payment.controller.ts";

export const paymentsRouter = Router();
paymentsRouter.get("/", paymentController.getAllPayments);
