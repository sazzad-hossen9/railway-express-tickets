import Link from "next/link"
import { ArrowRight } from "lucide-react"

import { formatDurationMinutes } from "@/lib/duration"
import { formatStationName, type PublicTrain } from "@/lib/train-search"

/**
 * Ticket-styled result card from the Figma results frame. It shows the journey
 * summary with the perforation and notches, then hands off to the dated seat screen
 * where the class and seat picker lives (ADR-028).
 */
export function TrainResultCard({ train }: Readonly<{ train: PublicTrain }>) {
  return (
    <article className="relative rounded-[14px] border border-line bg-white transition-colors hover:border-line-strong">
      <div className="px-4 pt-4 pb-3.5 sm:px-5 sm:pt-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-[17px] font-medium text-ink">{train.name}</h3>
            <p className="mt-0.5 font-mono text-[12px] font-medium text-ink-muted">
              #{train.code}
            </p>
          </div>
          <span className="rounded-full border border-brand-line bg-brand-tint px-2.5 py-0.5 text-[11px] font-medium text-brand-deep">
            Direct journey
          </span>
        </div>

        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium tracking-[0.08em] text-ink-muted uppercase">
              From
            </p>
            <p className="mt-1 truncate text-[16px] font-medium text-ink sm:text-[18px]">
              {formatStationName(train.fromStation)}
            </p>
          </div>

          <div className="flex min-w-[84px] flex-col items-center text-center">
            <p className="text-[13px] font-medium text-ink">
              {formatDurationMinutes(train.durationMinutes)}
            </p>
            <div aria-hidden className="mt-1.5 flex w-full min-w-[72px] items-center gap-1">
              <span className="size-2 shrink-0 rounded-full border-2 border-brand-mid bg-white" />
              <span className="h-px flex-1 bg-line-strong" />
              <span className="size-2 shrink-0 rounded-full bg-brand" />
            </div>
            <p className="mt-1 text-[11px] text-ink-subtle">Direct</p>
          </div>

          <div className="min-w-0 text-right">
            <p className="text-[11px] font-medium tracking-[0.08em] text-ink-muted uppercase">
              To
            </p>
            <p className="mt-1 truncate text-[16px] font-medium text-ink sm:text-[18px]">
              {formatStationName(train.toStation)}
            </p>
          </div>
        </div>
      </div>

      <div aria-hidden className="relative h-px">
        <span className="absolute inset-x-4 border-t border-dashed border-gold/70 sm:inset-x-5" />
        <span className="absolute top-1/2 -left-2 size-4 -translate-y-1/2 rounded-full border border-line bg-white" />
        <span className="absolute top-1/2 -right-2 size-4 -translate-y-1/2 rounded-full border border-line bg-white" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3.5 sm:px-5">
        <p className="text-[12px] leading-snug text-ink-muted">
          Choose a date, class and seat on the next step.
        </p>
        <Link
          href={`/trains/${train.id}`}
          className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-brand px-3 text-[11px] font-medium text-white transition-colors hover:bg-brand-dark"
        >
          View seats
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
    </article>
  )
}
