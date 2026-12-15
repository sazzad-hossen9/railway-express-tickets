"use client"

import { ArrowLeftRight } from "lucide-react"

import { cn } from "@/lib/utils"

interface StationFieldsProps {
  from: string
  to: string
  fromError?: string
  toError?: string
  onFromChange: (value: string) => void
  onToChange: (value: string) => void
  onSwap: () => void
  idPrefix: string
}

/**
 * From/To pair used by the desktop search bar and both mobile sheets. The inputs
 * point at the shared `train-station-options` datalist rendered by the page, which
 * is built from station names the API already knows.
 */
export function StationFields({
  from,
  to,
  fromError,
  toError,
  onFromChange,
  onToChange,
  onSwap,
  idPrefix,
}: StationFieldsProps) {
  return (
    <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2">
      <div className="min-w-0">
        <label
          htmlFor={`${idPrefix}-from`}
          className={cn(
            "flex h-[58px] min-w-0 flex-col justify-center gap-0.5 rounded-[10px] border border-line-strong bg-white px-3 transition-colors focus-within:border-brand focus-within:ring-3 focus-within:ring-brand/15",
            fromError && "border-destructive",
          )}
        >
          <span className="text-[11px] font-medium text-ink-muted">From</span>
          <input
            id={`${idPrefix}-from`}
            value={from}
            onChange={(event) => onFromChange(event.target.value)}
            list="train-station-options"
            placeholder="Dhaka"
            autoComplete="off"
            maxLength={60}
            aria-invalid={Boolean(fromError)}
            aria-describedby={fromError ? `${idPrefix}-from-error` : undefined}
            className="h-6 w-full min-w-0 bg-transparent text-[15px] font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-subtle"
          />
        </label>
        {fromError && (
          <p
            id={`${idPrefix}-from-error`}
            role="alert"
            className="mt-1 text-[12px] text-destructive"
          >
            {fromError}
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={onSwap}
        aria-label="Swap From and To stations"
        className="mt-[11px] grid size-9 shrink-0 place-items-center rounded-full border border-line-strong bg-white text-ink transition-colors hover:bg-surface focus-visible:border-brand focus-visible:ring-3 focus-visible:ring-brand/15"
      >
        <ArrowLeftRight className="size-4" aria-hidden />
      </button>

      <div className="min-w-0">
        <label
          htmlFor={`${idPrefix}-to`}
          className={cn(
            "flex h-[58px] min-w-0 flex-col justify-center gap-0.5 rounded-[10px] border border-line-strong bg-white px-3 transition-colors focus-within:border-brand focus-within:ring-3 focus-within:ring-brand/15",
            toError && "border-destructive",
          )}
        >
          <span className="text-[11px] font-medium text-ink-muted">To</span>
          <input
            id={`${idPrefix}-to`}
            value={to}
            onChange={(event) => onToChange(event.target.value)}
            list="train-station-options"
            placeholder="Chattogram"
            autoComplete="off"
            maxLength={60}
            aria-invalid={Boolean(toError)}
            aria-describedby={toError ? `${idPrefix}-to-error` : undefined}
            className="h-6 w-full min-w-0 bg-transparent text-[15px] font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-subtle"
          />
        </label>
        {toError && (
          <p
            id={`${idPrefix}-to-error`}
            role="alert"
            className="mt-1 text-[12px] text-destructive"
          >
            {toError}
          </p>
        )}
      </div>
    </div>
  )
}
