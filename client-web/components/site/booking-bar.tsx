import Link from "next/link"
import { ArrowLeftRight, ArrowRight } from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * The booking bar from the hero artboard.
 *
 * Only the visual shell is built here: the station, date and passenger pickers are
 * still plain buttons, so nothing is submitted or trusted yet. The server remains the
 * only place a fare or a seat count is calculated (see AGENTS.md invariants 3 and 4).
 */
export function BookingBar() {
  return (
    <div className="overflow-hidden rounded-[14px] border border-line bg-white shadow-[0_20px_45px_-18px_rgba(17,24,39,0.35)]">
      <div className="flex h-[47px] items-center justify-between gap-4 border-b border-line px-4 sm:px-6">
        <div className="flex h-full items-center gap-6">
          <button
            type="button"
            className="flex h-full items-center border-b-2 border-brand text-[14px] font-medium text-ink"
          >
            Book a seat
          </button>
          <Link
            href="/bookings/lookup"
            className="flex h-full items-center border-b-2 border-transparent text-[14px] font-medium text-ink-muted transition-colors hover:text-ink"
          >
            Find my booking
          </Link>
        </div>
        <p className="hidden text-[13px] text-ink-muted md:block">
          One-way · up to 4 passengers per booking
        </p>
      </div>

      <div className="grid grid-cols-2 gap-y-1 p-2 sm:p-0 lg:h-[111px] lg:grid-cols-[200fr_42px_200fr_190fr_170fr_210fr_auto] lg:gap-y-0 lg:p-0 xl:pl-1">
        <Field label="From" value="Dhaka" hint="Kamalapur" />
        <div className="hidden place-items-center lg:grid" aria-hidden>
          <span className="grid size-[42px] place-items-center rounded-full border border-line-strong bg-white">
            <ArrowLeftRight className="size-4 text-ink" />
          </span>
        </div>
        <Field label="To" value="Sylhet" hint="সিলেট" className="border-l border-line lg:border-l-0" />
        <Field divider label="Journey date" value="Wed, 18 Nov" hint="Wednesday" className="border-t border-line lg:border-t-0" />
        <Field divider label="Passengers" value="1 passenger" hint="Up to 4" className="border-t border-l border-line lg:border-t-0 lg:border-l-0" />
        <Field
          divider
          label="Class"
          value="Any class"
          hint="Shovan Chair to AC Berth"
          className="col-span-2 border-t border-line lg:col-span-1 lg:border-t-0"
        />
        <div className="col-span-2 mt-2 flex items-stretch p-2 lg:col-span-1 lg:mt-0 lg:items-center lg:justify-end lg:p-0 lg:pr-2">
          <Link
            href="/search"
            className="flex h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-brand px-4 text-[16px] font-medium whitespace-nowrap text-white transition-colors hover:bg-brand-dark lg:h-[72px] lg:w-[171px]"
          >
            Search trains
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </div>
  )
}

function Field({
  label,
  value,
  hint,
  className,
  divider,
}: {
  label: string
  value: string
  hint: string
  className?: string
  /** Hairline between cells on desktop: 56px tall, vertically centred like the artboard. */
  divider?: boolean
}) {
  return (
    <button
      type="button"
      className={cn(
        "relative flex min-w-0 flex-col items-start justify-center px-4 py-3 text-left transition-colors hover:bg-surface lg:px-3 lg:py-2 3xl:px-5",
        className,
      )}
    >
      <span className="text-[12px] font-medium text-ink-muted">{label}</span>
      <span className="mt-0.5 w-full truncate text-[20px] leading-tight font-medium text-ink lg:text-[18px] 3xl:text-[20px]">{value}</span>
      <span className="mt-0.5 w-full truncate text-[13px] text-ink-muted">{hint}</span>
      {divider && (
        <span aria-hidden className="absolute top-1/2 left-0 hidden h-14 w-px -translate-y-1/2 bg-line lg:block" />
      )}
    </button>
  )
}
