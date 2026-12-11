import express, { type Express, type Request, type Response } from "express";
import { availabilityRouter } from "./app/modules/availability/availability.route.ts";

const app: Express = express();

app.use("/availability", availabilityRouter);

app.get("/", (req: Request, res: Response) => {
  res.send("Hello World!");
});
export default app;
