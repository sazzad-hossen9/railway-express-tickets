import type { NextFunction, Request, Response } from "express";
import type { ZodError, ZodType } from "zod";

import { AppError } from "../errors/AppError.ts";

export interface RequestSchemas {
  params?: ZodType;
  query?: ZodType;
  body?: ZodType;
}

/** Matches `API_SPECIFICATION.md` §1.3: `details[] = {path, message}`. */
function toDetails(error: ZodError): { path: string; message: string }[] {
  return error.issues.map((issue) => ({
    path: issue.path.map(String).join(".") || "(root)",
    message: issue.message,
  }));
}

/**
 * Validates whichever request parts a route declares and stores the parsed values on
 * `res.locals.validated`. Controllers read only that object, so raw `req.body` and
 * `req.query` never reach services. Zod's default object mode strips unknown keys.
 */
export function validateRequest(schemas: RequestSchemas) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const validated: Record<string, unknown> = {};

    for (const key of ["params", "query", "body"] as const) {
      const schema = schemas[key];
      if (!schema) continue;

      const result = schema.safeParse(req[key]);
      if (!result.success) {
        throw new AppError("VALIDATION_ERROR", "Request validation failed.", {
          details: toDetails(result.error),
        });
      }
      validated[key] = result.data;
    }

    res.locals.validated = validated;
    next();
  };
}
