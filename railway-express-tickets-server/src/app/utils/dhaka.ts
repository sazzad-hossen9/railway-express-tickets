/**
 * `Asia/Dhaka` calendar helpers.
 *
 * Bangladesh has no DST, so a service date maps to an instant by a fixed +06:00
 * offset. Dates are still never parsed with `new Date("YYYY-MM-DD")`, which reads the
 * string as UTC midnight and shifts the calendar day for every caller west of UTC.
 */

/** Bangladesh Standard Time is UTC+06:00 all year (BUSINESS_LOGIC.md §10). */
const DHAKA_OFFSET_MINUTES = 6 * 60;

export const MAX_TRIP_ADVANCE_DAYS = 30;

export interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

/** Parses a strict `YYYY-MM-DD` string and rejects impossible dates such as 2026-02-30. */
export function parseCalendarDate(value: string): CalendarDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));

  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

/** Today's date in Dhaka as `YYYY-MM-DD`, independent of the server's own time zone. */
export function dhakaToday(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const read = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${read("year")}-${read("month")}-${read("day")}`;
}

/** Calendar arithmetic on a date string; no instant or host time zone is involved. */
export function addServiceDays(serviceDate: string, days: number): string {
  const parsed = parseCalendarDate(serviceDate);
  if (!parsed) throw new Error(`Invalid service date: ${serviceDate}`);

  const shifted = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + days));
  return shifted.toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` for two `YYYY-MM-DD` strings. */
export function daysBetween(from: string, to: string): number {
  const start = parseCalendarDate(from);
  const end = parseCalendarDate(to);
  if (!start || !end) throw new Error("Invalid service date");

  const startMs = Date.UTC(start.year, start.month - 1, start.day);
  const endMs = Date.UTC(end.year, end.month - 1, end.day);
  return Math.round((endMs - startMs) / 86_400_000);
}

/**
 * The UTC instant for a wall-clock time on a Dhaka service date.
 * `minutesFromMidnight` is local Dhaka time (480 = 08:00).
 */
export function dhakaWallClockToUtc(
  serviceDate: string,
  minutesFromMidnight: number,
): Date {
  const parsed = parseCalendarDate(serviceDate);
  if (!parsed) throw new Error(`Invalid service date: ${serviceDate}`);

  const midnightUtc = Date.UTC(parsed.year, parsed.month - 1, parsed.day);
  return new Date(midnightUtc + (minutesFromMidnight - DHAKA_OFFSET_MINUTES) * 60_000);
}
