import { z } from "zod";

const codeField = z
  .string()
  .trim()
  .min(1, "Train code is required.")
  .max(10, "Train code must be at most 10 characters.")
  .regex(/^[A-Za-z0-9-]+$/, "Use only letters, digits and dashes.")
  .transform((value) => value.toUpperCase());

const nameField = z
  .string()
  .trim()
  .min(2, "Train name must be at least 2 characters.")
  .max(80, "Train name must be at most 80 characters.");

const stationField = z
  .string()
  .trim()
  .min(2, "Station name must be at least 2 characters.")
  .max(60, "Station name must be at most 60 characters.");

const durationField = z.coerce
  .number({ message: "Duration must be a whole number of minutes." })
  .int("Duration must be a whole number of minutes.")
  .min(1, "Duration must be at least 1 minute.")
  .max(2880, "Duration must be at most 48 hours.");

function sameStation(from: string | undefined, to: string | undefined): boolean {
  return Boolean(from && to && from.trim().toLowerCase() === to.trim().toLowerCase());
}

export const createTrainSchema = z
  .object({
    code: codeField,
    name: nameField,
    fromStation: stationField,
    toStation: stationField,
    durationMinutes: durationField,
    active: z.boolean().optional().default(true),
  })
  .refine((value) => !sameStation(value.fromStation, value.toStation), {
    message: "From and To stations must be different.",
    path: ["toStation"],
  });

export const updateTrainSchema = z
  .object({
    code: codeField.optional(),
    name: nameField.optional(),
    fromStation: stationField.optional(),
    toStation: stationField.optional(),
    durationMinutes: durationField.optional(),
    active: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  })
  .refine((value) => !sameStation(value.fromStation, value.toStation), {
    message: "From and To stations must be different.",
    path: ["toStation"],
  });

export const trainIdParamsSchema = z.object({
  id: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "Train id must be a 24-character hex id."),
});

export const searchTrainsQuerySchema = z
  .object({
    from: stationField.optional(),
    to: stationField.optional(),
    sort: z
      .enum(["duration", "code"], { message: "sort must be duration or code." })
      .default("duration"),
  })
  .refine((value) => !sameStation(value.from, value.to), {
    message: "From and To stations must be different.",
    path: ["to"],
  });

export const listTrainsQuerySchema = z.object({
  active: z
    .enum(["true", "false"], { message: "active must be true or false." })
    .transform((value) => value === "true")
    .optional(),
  q: z.string().trim().max(80, "Search term must be at most 80 characters.").optional(),
  limit: z.coerce
    .number({ message: "limit must be a number." })
    .int("limit must be a whole number.")
    .min(1, "limit must be between 1 and 50.")
    .max(50, "limit must be between 1 and 50.")
    .default(20),
  cursor: z.string().min(1, "Cursor cannot be empty.").optional(),
});
