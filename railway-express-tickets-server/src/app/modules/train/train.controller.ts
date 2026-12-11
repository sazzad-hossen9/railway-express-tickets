import type { Request, Response } from "express";

const getAllTrains = async (req: Request, res: Response) => {
  res.send({ data: [345, 5678, 678] });
};
export default {
  getAllTrains,
};
