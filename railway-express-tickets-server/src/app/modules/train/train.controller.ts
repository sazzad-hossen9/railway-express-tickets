import type { Request, Response } from "express";
import allTrain from "./train.service.ts";
const getAllTrains = async (req: Request, res: Response) => {
  const train = await allTrain.loadAllTrains();
  res.send({ data: train });
};
export default {
  getAllTrains,
};
