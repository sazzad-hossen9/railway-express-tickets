import { z } from "zod";

import { parseCalendarDate } from "../../utils/dhaka.ts";
import { TRIP_CLASS_CODES } from "./trip.layout.ts";

const objectIdField = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Trip id must be a 24-character hex id.");

const serviceDateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date in YYYY-MM-DD format.")
  .refine((value) => parseCalendarDate(value) !== null, {
    message: "Choose a real calendar date.",
  });

export const tripLookupQuerySchema = z.object({
  trainId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "Train id must be a 24-character hex id."),
  serviceDate: serviceDateField,
});

export const tripIdParamsSchema = z.object({
  tripId: objectIdField,
});

export const seatMapQuerySchema = z.object({
  classCode: z.enum(TRIP_CLASS_CODES, { message: "Choose a known travel class." }),
});
