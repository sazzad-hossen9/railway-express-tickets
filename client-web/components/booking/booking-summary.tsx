import type { ReactNode } from "react"

import type { BookingDraft } from "@/lib/booking-draft"
import {
  formatBdt,
  formatClock,
  formatServiceDate,
  formatStationName,
} from "@/lib/trips"

/**
 * Journey summary shared by the passenger and review steps. It only reflects the
 * client draft; the API re-prices every seat when the booking is created.
 */
export function BookingDraftSummary({
  draft,
  heading = "Your booking",
  children,
}: Readonly<{
  draft: BookingDraft
  heading?: string
  children?: ReactNode
}>) {
  const totalPoisha = draft.farePoisha * draft.seats.length

  return (
    <div className="rounded-[14px] border border-line bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <h2 className="text-[14px] font-medium text-ink">{heading}</h2>
        <span className="rounded-full bg-brand-tint px-2 py-0.5 text-[11px] font-medium text-brand-deep">
          {draft.seats.length} {draft.seats.length === 1 ? "seat" : "seats"}
        </span>
      </div>

      <div className="space-y-3 px-4 py-4">
        <div>
          <p className="text-[13px] font-medium text-ink">{draft.trainName}</p>
          <p className="mt-0.5 font-mono text-[11px] text-ink-muted">#{draft.trainCode}</p>
        </div>

        <dl className="space-y-2 text-[12px]">
          <div className="flex justify-between gap-3">
            <dt className="text-ink-muted">Date</dt>
            <dd className="text-right font-medium text-ink">
              {formatServiceDate(draft.serviceDate)}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink-muted">Departs</dt>
            <dd className="text-right font-medium text-ink">
              {formatClock(draft.departureAt)} · provisional
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink-muted">Route</dt>
            <dd className="text-right font-medium text-ink">
              {formatStationName(draft.fromName)} → {formatStationName(draft.toName)}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink-muted">Class</dt>
            <dd className="text-right font-medium text-ink">{draft.className}</dd>
          </div>
        </dl>

        <div className="border-t border-line pt-3">
          <p className="text-[11px] font-medium tracking-[0.06em] text-ink-muted uppercase">
            Seats
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {draft.seats.map((seat) => (
              <span
                key={seat.seatId}
                className="rounded-[6px] bg-brand-tint px-2 py-1 font-mono text-[11px] font-medium text-brand-deep"
              >
                {seat.label}
              </span>
            ))}
          </div>
        </div>

        <div className="space-y-1.5 border-t border-line pt-3 text-[12px]">
          <div className="flex justify-between gap-3">
            <span className="text-ink-muted">
              {draft.className} · {formatBdt(draft.farePoisha)} × {draft.seats.length}
            </span>
            <span className="font-medium text-ink">{formatBdt(totalPoisha)}</span>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
            <span className="text-[13px] font-medium text-ink">Total</span>
            <span className="text-[18px] font-medium tracking-[-0.01em] text-ink">
              {formatBdt(totalPoisha)}
            </span>
          </div>
        </div>

        {children}
      </div>
    </div>
  )
}
