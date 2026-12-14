import cors from "cors";
import express, { type Express, type Request, type Response } from "express";
import { toNodeHandler } from "better-auth/node";

import { env } from "./app/config/env.ts";
import { AppError } from "./app/errors/AppError.ts";
import { auth } from "./app/lib/auth.ts";
import { globalErrorHandler } from "./app/middlewares/globalErrorHandler.ts";
import { notFound } from "./app/middlewares/notFound.ts";
import { requestId } from "./app/middlewares/requestId.ts";
import router from "./app/routes/index.ts";

const app: Express = express();

app.disable("x-powered-by");

// Correlation id first, so every later middleware and the error handler can log it.
app.use(requestId);

// CORS (with credentials) must be applied before Better Auth so its responses carry
// the headers the browser needs for the cross-origin session cookie.
app.use(
  cors({
    origin: [...env.clientOrigins],
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
  }),
);

// Better Auth reads the raw request body, so it is mounted before express.json().
// Express 5 wildcard syntax: a bare "*" is not valid.
app.all("/api/auth/*splat", toNodeHandler(auth));

app.use(express.json({ limit: "1mb" }));

app.use("/api/v1", router);

app.get("/", (_req: Request, res: Response) => {
  res.json({ data: { name: "RailBondhu API", status: "ok" } });
});

app.use(notFound);
app.use(globalErrorHandler);

export { AppError };
export default app;
