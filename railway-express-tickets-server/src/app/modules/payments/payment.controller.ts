import type { Request, Response } from "express";
import paymentService from "./payment.service.ts";

const getAllPayments = async (req: Request, res: Response) => {
  const payment = await paymentService.loadAllPayments();
  res.send({ data: payment });
};
export default {
  getAllPayments,
};
