import type { Request, Response } from "express";

import { getAuthContext } from "../../middlewares/auth.ts";
import type {
  BookingListQuery,
  CancelBookingInput,
  CreateBookingInput,
} from "./booking.interface.ts";
import * as bookingService from "./booking.service.ts";

interface ValidatedInput {
  params?: unknown;
  query?: unknown;
  body?: unknown;
}

function validated(res: Response): ValidatedInput {
  return (res.locals.validated ?? {}) as ValidatedInput;
}

function requestIdOf(res: Response): string {
  return typeof res.locals.requestId === "string" ? res.locals.requestId : "unknown";
}

const list = async (req: Request, res: Response): Promise<void> => {
  const actor = getAuthContext(req);
  const query = validated(res).query as {
    status?: BookingListQuery["statuses"];
    limit: number;
    cursor?: string;
  };

  const result = await bookingService.listBookings(actor, {
    statuses: query.status,
    limit: query.limit,
    cursor: query.cursor,
  });

  res.status(200).json({
    data: result.items,
    meta: { nextCursor: result.nextCursor, hasMore: result.hasMore },
  });
};

const getOne = async (req: Request, res: Response): Promise<void> => {
  const actor = getAuthContext(req);
  const params = validated(res).params as { id: string };
  const booking = await bookingService.getBooking(actor, params.id);

  res.status(200).json({ data: booking });
};

const create = async (req: Request, res: Response): Promise<void> => {
  const actor = getAuthContext(req);
  const body = validated(res).body as CreateBookingInput;
  const result = await bookingService.createBooking(
    actor,
    body,
    req.get("idempotency-key"),
    requestIdOf(res),
  );

  // A replayed idempotent request returns the original booking with 200; a fresh one
  // is a 201. Both bodies are identical, so clients can treat either as success.
  if (result.replayed) res.setHeader("Idempotency-Replayed", "true");
  res.status(result.replayed ? 200 : 201).json({ data: result.booking });
};

const cancel = async (req: Request, res: Response): Promise<void> => {
  const actor = getAuthContext(req);
  const params = validated(res).params as { id: string };
  const body = (validated(res).body ?? {}) as CancelBookingInput;
  const booking = await bookingService.cancelBooking(
    actor,
    params.id,
    body,
    requestIdOf(res),
  );

  res.status(200).json({ data: booking });
};

export default { list, getOne, create, cancel };
