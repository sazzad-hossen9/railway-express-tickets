import express, { type Request, type Response } from "express";

export const availabilityRouter = express.Router();

availabilityRouter.get("/", (req: Request, res: Response) => {
  res.send("server is coming ");
});

availabilityRouter.get("/events", (req, res) => {
  res.send({ massage: "tom tom" });
});
// mount the router on an app
// app.use('/calendar', router);
