import { createHash } from "node:crypto";

/**
 * Provisional seat inventory (ADR-028).
 *
 * The catalogue has no `coachclasses`, `coaches`, `seats` or `fares` collections yet,
 * so a trip's seats and fares are derived deterministically from this layout and the
 * train's duration. Nothing here is a source of truth for money or capacity:
 * `bookingseats` remains the authority on which seat is taken, and the same layout is
 * recomputed on every read so a seat id can never drift between requests.
 *
 * Replacing this with the catalogue collections must keep the same public DTO and
 * seed real seat documents with these ids once, or existing bookings lose their map.
 */

export const TRIP_CLASS_CODES = ["AC_CHAIR", "SNIGDHA", "SHOVAN"] as const;

export type TripClassCode = (typeof TRIP_CLASS_CODES)[number];

export interface TripClassDefinition {
  classCode: TripClassCode;
  name: string;
  /** Fare contribution per journey minute, in integer poisha. */
  ratePerMinutePoisha: number;
  coaches: number;
  rows: number;
  /** Seat letters per row; four gives the 2+2 layout the Figma frame uses. */
  columns: number;
  coachPrefix: string;
}

export const TRIP_CLASS_DEFINITIONS: readonly TripClassDefinition[] = [
  {
    classCode: "AC_CHAIR",
    name: "AC Chair",
    ratePerMinutePoisha: 320,
    coaches: 1,
    rows: 10,
    columns: 4,
    coachPrefix: "A",
  },
  {
    classCode: "SNIGDHA",
    name: "Snigdha",
    ratePerMinutePoisha: 225,
    coaches: 2,
    rows: 10,
    columns: 4,
    coachPrefix: "S",
  },
  {
    classCode: "SHOVAN",
    name: "Shovan",
    ratePerMinutePoisha: 100,
    coaches: 2,
    rows: 12,
    columns: 4,
    coachPrefix: "SH",
  },
];

const SEAT_LETTERS = ["A", "B", "C", "D"] as const;

export function findTripClass(classCode: string): TripClassDefinition | null {
  return TRIP_CLASS_DEFINITIONS.find((item) => item.classCode === classCode) ?? null;
}

/**
 * Fare for the whole journey, rounded to whole taka. The gateway minimum is 10 BDT
 * (1000 poisha), which every published class clears even on a short run.
 */
export function fareForClass(
  durationMinutes: number,
  definition: TripClassDefinition,
): number {
  const raw = durationMinutes * definition.ratePerMinutePoisha;
  return Math.max(1000, Math.round(raw / 100) * 100);
}

export function totalSeatsForClass(definition: TripClassDefinition): number {
  return definition.coaches * definition.rows * definition.columns;
}

export function coachCodeFor(
  definition: TripClassDefinition,
  coachIndex: number,
): string {
  return `${definition.coachPrefix}${coachIndex + 1}`;
}

export function seatLabelFor(row: number, column: number): string {
  return `${row}${SEAT_LETTERS[column - 1] ?? "?"}`;
}

/**
 * A stable 24-hex id per (trip, class, coach, seat). Mongo's ObjectId shape keeps the
 * wire contract valid while the catalogue's real `seats` collection is still absent.
 */
export function seatIdFor(
  tripId: string,
  classCode: TripClassCode,
  coachCode: string,
  label: string,
): string {
  return createHash("sha256")
    .update(`${tripId}:${classCode}:${coachCode}:${label}`)
    .digest("hex")
    .slice(0, 24);
}

export interface LayoutSeat {
  seatId: string;
  label: string;
  row: number;
  column: number;
}

export interface LayoutCoach {
  code: string;
  rows: number;
  columns: number;
  seats: LayoutSeat[];
}

/** Expands the class layout into the coach/seat rows both the map and booking use. */
export function buildClassCoaches(
  tripId: string,
  definition: TripClassDefinition,
): LayoutCoach[] {
  return Array.from({ length: definition.coaches }, (_, coachIndex) => {
    const code = coachCodeFor(definition, coachIndex);
    const seats: LayoutSeat[] = [];

    for (let row = 1; row <= definition.rows; row += 1) {
      for (let column = 1; column <= definition.columns; column += 1) {
        const label = seatLabelFor(row, column);
        seats.push({
          seatId: seatIdFor(tripId, definition.classCode, code, label),
          label,
          row,
          column,
        });
      }
    }

    return { code, rows: definition.rows, columns: definition.columns, seats };
  });
}
