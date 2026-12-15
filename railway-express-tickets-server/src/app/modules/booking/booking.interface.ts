import type {
  BookingStatus,
  Gender,
  RefundReason,
} from "./booking.model.ts";

export interface CreateBookingPassengerInput {
  seatId: string;
  name: string;
  age: number;
  gender: Gender;
  idNumber?: string;
}

export interface CreateBookingInput {
  tripId: string;
  passengers: CreateBookingPassengerInput[];
  contact: {
    email: string;
    phone: string;
  };
  expectedTotalPoisha?: number;
}

export interface BookingTripDto {
  trainCode: string;
  trainName: string;
  fromName: string;
  toName: string;
  serviceDate: string;
  departureAt: string;
  arrivalAt: string;
  durationMinutes: number;
}

export interface BookingSeatDto {
  seatId: string;
  label: string;
  coachCode: string;
}

export interface BookingPassengerDto {
  name: string;
  age: number;
  gender: Gender;
  seatLabel: string;
  farePoisha: number;
}

export interface BookingSummaryDto {
  id: string;
  pnr: string;
  status: BookingStatus;
  trip: BookingTripDto;
  classCode: string;
  className: string;
  seats: BookingSeatDto[];
  seatCount: number;
  totalAmountPoisha: number;
  expiresAt: string;
  createdAt: string;
}

export interface BookingDetailDto extends BookingSummaryDto {
  passengers: BookingPassengerDto[];
  contact: {
    email: string;
    phone: string;
  };
  confirmedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  refundEligible: boolean;
  refundReason: RefundReason | null;
}

export interface BookingListQuery {
  statuses?: BookingStatus[];
  limit: number;
  cursor?: string;
}

export interface BookingListResult {
  items: BookingSummaryDto[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface CancelBookingInput {
  reason?: string;
}
