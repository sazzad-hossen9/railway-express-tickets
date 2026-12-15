import type { PublicTrain } from "@/lib/train-search"
import { cn } from "@/lib/utils"

export type DurationFilterId = "short" | "medium" | "long"

interface DurationFilterOption {
  id: DurationFilterId
  label: string
  /** Inclusive bounds in whole minutes; `null` means the bucket is open-ended. */
  min: number
  max: number | null
}

/**
 * Real facets for the interim catalogue. The Figma filters panel offers departure
 * times, travel classes and live seat counts; none of those exist until schedules,
 * fares and seat rows ship, so this panel exposes the one thing the catalogue can
 * prove — how long the journey takes (ADR-027).
 */
export const DURATION_FILTERS: readonly DurationFilterOption[] = [
  { id: "short", label: "Under 4h", min: 1, max: 239 },
  { id: "medium", label: "4h – 8h", min: 240, max: 480 },
  { id: "long", label: "Over 8h", min: 481, max: null },
]

export function matchesDurationFilter(
  minutes: number,
  filter: DurationFilterOption,
): boolean {
  if (minutes < filter.min) return false
  return filter.max === null || minutes <= filter.max
}

export function countDurationFilters(
  trains: readonly PublicTrain[],
): Record<DurationFilterId, number> {
  const counts: Record<DurationFilterId, number> = { short: 0, medium: 0, long: 0 }

  for (const train of trains) {
    for (const filter of DURATION_FILTERS) {
      if (matchesDurationFilter(train.durationMinutes, filter)) counts[filter.id] += 1
    }
  }

  return counts
}

export function filterByDuration(
  trains: readonly PublicTrain[],
  selected: ReadonlySet<DurationFilterId>,
): PublicTrain[] {
  if (selected.size === 0) return [...trains]

  return trains.filter((train) =>
    DURATION_FILTERS.some(
      (filter) => selected.has(filter.id) && matchesDurationFilter(train.durationMinutes, filter),
    ),
  )
}

export function DurationFilter({
  counts,
  selected,
  onToggle,
}: Readonly<{
  counts: Record<DurationFilterId, number>
  selected: ReadonlySet<DurationFilterId>
  onToggle: (id: DurationFilterId) => void
}>) {
  return (
    <fieldset>
      <legend className="text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase">
        Journey duration
      </legend>
      <div className="mt-2.5 space-y-0.5">
        {DURATION_FILTERS.map((filter) => {
          const active = selected.has(filter.id)
          return (
            <label
              key={filter.id}
              className={cn(
                "flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-[13px] text-ink transition-colors hover:bg-surface",
                active && "bg-brand-tint/60",
              )}
            >
              <input
                type="checkbox"
                checked={active}
                onChange={() => onToggle(filter.id)}
                className="size-4 shrink-0 rounded border-line-strong accent-brand"
              />
              <span className="min-w-0 flex-1">{filter.label}</span>
              <span className="text-[12px] text-ink-subtle">{counts[filter.id]}</span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
