import type { TripClassCode } from "./trip.layout.ts";

export type TripStatus = "SCHEDULED" | "DEPARTED" | "CANCELLED" | "COMPLETED";

export interface TripLookupQuery {
  trainId: string;
  serviceDate: string;
}

export interface TripClassDto {
  classCode: TripClassCode;
  name: string;
  farePoisha: number;
  seatsAvailable: number;
  totalSeats: number;
}

/**
 * Public trip detail. It is a snapshot of the train's service summary plus derived
 * fares and availability; it never exposes the catalogue's creator snapshot.
 */
export interface TripDto {
  tripId: string;
  status: TripStatus;
  serviceDate: string;
  departureAt: string;
  arrivalAt: string;
  bookingCutoffAt: string;
  bookable: boolean;
  train: {
    id: string;
    code: string;
    name: string;
  };
  from: { name: string };
  to: { name: string };
  durationMinutes: number;
  classes: TripClassDto[];
}

export type SeatStatus = "AVAILABLE" | "RESERVED" | "BOOKED";

export interface SeatMapSeatDto {
  seatId: string;
  label: string;
  row: number;
  column: number;
  status: SeatStatus;
  /** Present only while a `PENDING_PAYMENT` booking holds the seat. */
  paymentExpiresAt?: string;
}

export interface SeatMapCoachDto {
  code: string;
  rows: number;
  columns: number;
  seats: SeatMapSeatDto[];
}

export interface SeatMapDto {
  tripId: string;
  classCode: TripClassCode;
  className: string;
  farePoisha: number;
  coaches: SeatMapCoachDto[];
  updatedAt: string;
}

export interface SeatMapQuery {
  classCode: TripClassCode;
}
