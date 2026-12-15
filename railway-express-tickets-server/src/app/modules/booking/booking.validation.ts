import { z } from "zod";

const objectIdField = (label: string) =>
  z.string().regex(/^[0-9a-fA-F]{24}$/, `${label} must be a 24-character hex id.`);

const passengerNameField = z
  .string()
  .trim()
  .min(2, "Passenger name must be at least 2 characters.")
  .max(80, "Passenger name must be at most 80 characters.")
  .regex(
    /^[\p{L} .'-]+$/u,
    "Use letters, spaces, dots, apostrophes and dashes only.",
  );

const passengerAgeField = z
  .number({ message: "Age must be a whole number." })
  .int("Age must be a whole number.")
  .min(1, "Age must be between 1 and 120.")
  .max(120, "Age must be between 1 and 120.");

const genderField = z.enum(["MALE", "FEMALE", "OTHER"], {
  message: "Choose Male, Female or Other.",
});

const idNumberField = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9]{4,30}$/, "ID number must be 4–30 letters or digits.")
  .optional();

const passengerSchema = z.object({
  seatId: objectIdField("Seat id"),
  name: passengerNameField,
  age: passengerAgeField,
  gender: genderField,
  idNumber: idNumberField,
});

const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address.")
  .max(254, "Email address is too long.");

/**
 * Accepts the two shapes the API documents (`01XXXXXXXXX` and `+8801XXXXXXXXX`) and
 * stores one canonical E.164 value. The phone is contact data only in v1.
 */
const phoneField = z
  .string()
  .trim()
  .transform((value) => value.replace(/[\s()-]/g, ""))
  .refine((value) => /^(?:\+8801[3-9]\d{8}|01[3-9]\d{8})$/.test(value), {
    message: "Enter a Bangladeshi mobile number, e.g. 01712345678.",
  })
  .transform((value) => (value.startsWith("+880") ? value : `+880${value.slice(1)}`));

export const createBookingSchema = z
  .object({
    tripId: objectIdField("Trip id"),
    passengers: z
      .array(passengerSchema)
      .min(1, "Choose at least one seat.")
      .max(6, "You can book up to 6 seats at once.")
      .refine(
        (passengers) => new Set(passengers.map((item) => item.seatId)).size === passengers.length,
        { message: "Each passenger needs a different seat." },
      ),
    contact: z.object({
      email: emailField,
      phone: phoneField,
    }),
    expectedTotalPoisha: z
      .number({ message: "Expected total must be an integer amount in poisha." })
      .int("Expected total must be an integer amount in poisha.")
      .min(0, "Expected total cannot be negative.")
      .optional(),
  });

export const bookingIdParamsSchema = z.object({
  id: objectIdField("Booking id"),
});

const bookingStatusField = z.enum([
  "PENDING_PAYMENT",
  "CONFIRMED",
  "PAYMENT_EXCEPTION",
  "EXPIRED",
  "CANCELLED",
  "REFUNDED",
]);

export const listBookingsQuerySchema = z.object({
  status: z
    .string()
    .trim()
    .transform((value) =>
      value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    )
    .pipe(z.array(bookingStatusField).max(6))
    .optional(),
  limit: z.coerce
    .number({ message: "limit must be a number." })
    .int("limit must be a whole number.")
    .min(1, "limit must be between 1 and 50.")
    .max(50, "limit must be between 1 and 50.")
    .default(20),
  cursor: z.string().min(1, "Cursor cannot be empty.").optional(),
});

export const cancelBookingSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Reason must be at least 3 characters.")
    .max(200, "Reason must be at most 200 characters.")
    .optional(),
});
