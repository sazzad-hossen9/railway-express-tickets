"use client"

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  ChevronDown,
  Pencil,
  RotateCcw,
  Search,
  SlidersHorizontal,
  TrainFront,
  TriangleAlert,
} from "lucide-react"

import { DurationFilter } from "@/components/search/duration-filter"
import {
  countDurationFilters,
  filterByDuration,
  type DurationFilterId,
} from "@/components/search/duration-filter"
import { StationFields } from "@/components/search/station-fields"
import { TrainResultCard } from "@/components/search/train-result-card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  formatStationName,
  listTrainStations,
  searchTrains,
  type PublicTrain,
  type TrainSearchSort,
  type TrainStationFacet,
} from "@/lib/train-search"
import { cn } from "@/lib/utils"

type SearchStatus = "loading" | "ready" | "error" | "invalid"

const SORT_OPTIONS: { value: TrainSearchSort; label: string }[] = [
  { value: "duration", label: "Duration" },
  { value: "code", label: "Train code" },
]

const HEADER_OFFSET_CLASS = "top-[69px]"

function sortLabel(sort: TrainSearchSort): string {
  return SORT_OPTIONS.find((option) => option.value === sort)?.label ?? "Duration"
}

function resultCountLabel(
  status: SearchStatus,
  shown: number,
  total: number,
  filtered: boolean,
): string {
  if (status === "loading") return "Searching trains…"
  if (status === "error") return "Search unavailable"
  if (status === "invalid") return "Choose two different stations"
  if (filtered)
    return `${shown} of ${total} ${total === 1 ? "train" : "trains"}`
  return `${total} ${total === 1 ? "train" : "trains"}`
}

/**
 * Interim public train search (ADR-027).
 *
 * The results page from the Figma file expects dated trips with fares and live seat
 * counts. Those collections do not exist yet, so this screen searches the train
 * catalogue's service summary and shows only what the API can prove: the route and the
 * journey time. Filters are limited to duration bands for the same reason — inventing
 * a fare filter would be a lie. Sorting and filtering stay in the URL so a result is
 * shareable, and every read is unauthenticated: guests may search.
 */
export function TrainSearch({
  initialFrom = "",
  initialTo = "",
  initialSort = "duration",
}: Readonly<{
  initialFrom?: string
  initialTo?: string
  initialSort?: TrainSearchSort
}>) {
  const router = useRouter()

  const [from, setFrom] = useState(initialFrom)
  const [to, setTo] = useState(initialTo)
  const [toError, setToError] = useState<string | null>(null)

  const [committed, setCommitted] = useState({
    from: initialFrom,
    to: initialTo,
    sort: initialSort,
  })

  const [filters, setFilters] = useState<ReadonlySet<DurationFilterId>>(new Set())
  const [loaded, setLoaded] = useState<{ key: string; items: PublicTrain[] } | null>(null)
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [stations, setStations] = useState<TrainStationFacet[]>([])

  const [editOpen, setEditOpen] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [sortOpen, setSortOpen] = useState(false)
  const [draft, setDraft] = useState({ from: initialFrom, to: initialTo })
  const [sheetError, setSheetError] = useState<string | null>(null)

  const { from: queryFrom, to: queryTo, sort } = committed
  const queryKey = `${queryFrom}\u0000${queryTo}\u0000${sort}\u0000${reloadToken}`

  // Station suggestions are a convenience only; a failure here never blocks a search.
  useEffect(() => {
    const controller = new AbortController()
    listTrainStations(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setStations(items)
      })
      .catch(() => {
        // Datalist suggestions stay empty; typing a station still works.
      })
    return () => controller.abort()
  }, [])

  // A hand-edited URL can repeat the same station. The UI blocks it on submit, so this
  // only guards deep links: show the inline error instead of turning the API's 400 into
  // a scary "search unavailable" card.
  const sameStation = Boolean(
    queryFrom && queryTo && queryFrom.toLowerCase() === queryTo.toLowerCase(),
  )

  useEffect(() => {
    if (sameStation) return
    const controller = new AbortController()

    searchTrains({ from: queryFrom, to: queryTo, sort }, controller.signal)
      .then((items) => {
        if (controller.signal.aborted) return
        setLoaded({ key: queryKey, items })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setFailure({
          key: queryKey,
          message:
            error instanceof Error
              ? error.message
              : "The search didn't go through. Try again.",
        })
      })

    return () => controller.abort()
  }, [queryKey, queryFrom, queryTo, sort, sameStation])

  // The request key decides which answer belongs on screen, so a late response for an
  // older query can never overwrite a newer one and no state has to be reset up front.
  const results = useMemo(
    () => (loaded?.key === queryKey ? loaded.items : []),
    [loaded, queryKey],
  )
  const status: SearchStatus = sameStation
    ? "invalid"
    : loaded?.key === queryKey
      ? "ready"
      : failure?.key === queryKey
        ? "error"
        : "loading"
  const errorMessage = failure?.key === queryKey ? failure.message : ""

  const syncUrl = useCallback(
    (nextFrom: string, nextTo: string, nextSort: TrainSearchSort) => {
      const params = new URLSearchParams()
      if (nextFrom) params.set("from", nextFrom)
      if (nextTo) params.set("to", nextTo)
      if (nextSort !== "duration") params.set("sort", nextSort)
      const query = params.toString()
      window.history.replaceState(null, "", query ? `/search?${query}` : "/search")
    },
    [],
  )

  const commitSearch = useCallback(
    (nextFrom: string, nextTo: string, nextSort: TrainSearchSort = sort) => {
      const trimmedFrom = nextFrom.trim()
      const trimmedTo = nextTo.trim()

      if (
        trimmedFrom &&
        trimmedTo &&
        trimmedFrom.toLowerCase() === trimmedTo.toLowerCase()
      ) {
        setToError("From and To can't be the same station.")
        return false
      }

      setToError(null)
      setFrom(trimmedFrom)
      setTo(trimmedTo)
      setCommitted({ from: trimmedFrom, to: trimmedTo, sort: nextSort })
      syncUrl(trimmedFrom, trimmedTo, nextSort)
      return true
    },
    [sort, syncUrl],
  )

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    commitSearch(from, to)
  }

  const handleSwap = () => {
    setFrom(to)
    setTo(from)
  }

  const openEditSheet = () => {
    setDraft({ from: committed.from, to: committed.to })
    setSheetError(null)
    setEditOpen(true)
  }

  const handleSheetSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextFrom = draft.from.trim()
    const nextTo = draft.to.trim()

    if (nextFrom && nextTo && nextFrom.toLowerCase() === nextTo.toLowerCase()) {
      setSheetError("From and To can't be the same station.")
      return
    }

    setSheetError(null)
    commitSearch(nextFrom, nextTo)
    setEditOpen(false)
  }

  const changeSort = (nextSort: TrainSearchSort) => {
    setCommitted((current) => ({ ...current, sort: nextSort }))
    syncUrl(committed.from, committed.to, nextSort)
  }

  const toggleFilter = (id: DurationFilterId) => {
    setFilters((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const clearFilters = () => setFilters(new Set())

  const searchEverything = () => {
    clearFilters()
    commitSearch("", "")
  }

  const counts = useMemo(() => countDurationFilters(results), [results])
  const visible = useMemo(() => filterByDuration(results, filters), [results, filters])
  const filtered = filters.size > 0
  const countText = resultCountLabel(status, visible.length, results.length, filtered)

  const summaryTitle =
    committed.from && committed.to
      ? `${formatStationName(committed.from)} → ${formatStationName(committed.to)}`
      : committed.from
        ? `From ${formatStationName(committed.from)}`
        : committed.to
          ? `To ${formatStationName(committed.to)}`
          : "All trains in the catalogue"
  const summarySubtitle = [
    filtered ? "Filtered duration" : "Any duration",
    status === "ready"
      ? `${visible.length} ${visible.length === 1 ? "train" : "trains"}`
      : status === "loading"
        ? "Searching…"
        : status === "invalid"
          ? "Same station twice"
          : "Unavailable",
  ].join(" · ")

  const stationChips = stations.slice(0, 6)

  return (
    <>
      <datalist id="train-station-options">
        {stations.map((station) => (
          <option key={station.name} value={station.name}>
            {station.trainCount} {station.trainCount === 1 ? "train" : "trains"}
          </option>
        ))}
      </datalist>

      {/* Desktop search bar — the Figma layout keeps this above the filters + results. */}
      <div className="hidden border-b border-line bg-white lg:block">
        <div className="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 xl:px-[120px]">
          <form onSubmit={handleSubmit} className="flex items-start gap-3" noValidate>
            <StationFields
              from={from}
              to={to}
              toError={
                toError ??
                (sameStation ? "From and To can't be the same station." : undefined)
              }
              onFromChange={setFrom}
              onToChange={(value) => {
                setTo(value)
                if (toError) setToError(null)
              }}
              onSwap={handleSwap}
              idPrefix="desktop-search"
            />
            <button
              type="submit"
              className="mt-[11px] inline-flex h-[58px] shrink-0 items-center gap-2 rounded-[10px] bg-brand px-6 text-[15px] font-medium text-white transition-colors hover:bg-brand-dark focus-visible:ring-3 focus-visible:ring-brand/25 focus-visible:outline-none"
            >
              <Search className="size-4" aria-hidden />
              Search trains
            </button>
          </form>
          <p className="mt-2 text-[12px] text-ink-muted">
            Search the train catalogue. Dates, fares and live seats arrive with the
            timetable.
          </p>
        </div>
      </div>

      {/* Mobile sticky summary, with the edit-search sheet and the filters sheet. */}
      <div
        className={cn(
          "sticky z-40 border-b border-line bg-white lg:hidden",
          HEADER_OFFSET_CLASS,
        )}
      >
        <div className="flex items-center gap-2.5 px-4 py-2.5">
          <button
            type="button"
            aria-label="Go back"
            onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
            className="grid size-9 shrink-0 place-items-center rounded-[8px] border border-line text-ink transition-colors hover:bg-surface"
          >
            <ArrowLeft className="size-4" aria-hidden />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-ink">{summaryTitle}</p>
            <p className="truncate text-[11px] text-ink-muted">{summarySubtitle}</p>
          </div>
          <button
            type="button"
            onClick={openEditSheet}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[8px] border border-line px-2.5 text-[12px] font-medium text-ink transition-colors hover:bg-surface"
          >
            <Pencil className="size-3.5" aria-hidden />
            Edit search
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-2">
          <p aria-live="polite" className="text-[12px] font-medium text-ink">
            {countText}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSortOpen(true)}
              aria-haspopup="dialog"
              className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-line-strong px-2.5 text-[12px] font-medium text-ink"
            >
              {sortLabel(sort)}
              <ChevronDown className="size-3.5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setFiltersOpen(true)}
              aria-haspopup="dialog"
              className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-line-strong px-2.5 text-[12px] font-medium text-ink"
            >
              <SlidersHorizontal className="size-3.5" aria-hidden />
              Filters
              {filtered && (
                <span className="grid size-4 place-items-center rounded-full bg-brand text-[10px] font-semibold text-white">
                  {filters.size}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-[1440px] gap-6 px-4 py-5 sm:px-6 lg:py-7 xl:px-[120px]">
        <aside className="hidden w-[264px] shrink-0 lg:block">
          <div className="sticky top-[94px] rounded-[14px] border border-line bg-white">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <h2 className="text-[14px] font-medium text-ink">Filters</h2>
              <button
                type="button"
                onClick={clearFilters}
                disabled={!filtered}
                className="text-[12px] font-medium text-brand transition-colors hover:text-brand-dark disabled:text-ink-subtle disabled:hover:text-ink-subtle"
              >
                Clear all
              </button>
            </div>
            <div className="px-4 py-3">
              <DurationFilter
                counts={counts}
                selected={filters}
                onToggle={toggleFilter}
              />
            </div>
            <p className="border-t border-line px-4 py-3 text-[12px] leading-relaxed text-ink-muted">
              Duration filters apply to the catalogue. Live seats and fares appear once
              you open a train.
            </p>
          </div>
        </aside>

        <section aria-label="Search results" className="min-w-0 flex-1">
          <div className="mb-4 hidden items-end justify-between gap-4 lg:flex">
            <div>
              <p aria-live="polite" className="text-[15px] font-medium text-ink">
                {countText}
              </p>
              <p className="mt-0.5 text-[12px] text-ink-muted">
                {committed.from || committed.to
                  ? "Matching trains in the catalogue"
                  : "Every active train with a recorded route"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[12px] font-medium text-ink-muted">Sort</span>
              <div
                role="group"
                aria-label="Sort results"
                className="flex items-center gap-0.5 rounded-[8px] bg-surface p-0.5"
              >
                {SORT_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={sort === option.value}
                    onClick={() => changeSort(option.value)}
                    className={cn(
                      "h-7 rounded-[6px] px-3 text-[12px] font-medium transition-colors",
                      sort === option.value
                        ? "bg-white text-ink shadow-[0_1px_2px_rgba(17,24,39,0.08)]"
                        : "text-ink-muted hover:text-ink",
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {status === "invalid" && (
            <div className="rounded-[14px] border border-line bg-white px-5 py-8 text-center">
              <TriangleAlert className="mx-auto size-6 text-destructive" aria-hidden />
              <p className="mt-3 text-[15px] font-medium text-ink">
                From and To are the same station
              </p>
              <p className="mx-auto mt-1 max-w-[420px] text-[13px] text-ink-muted">
                Pick two different stops to see matching trains, or browse the whole
                catalogue.
              </p>
              <button
                type="button"
                onClick={searchEverything}
                className="mt-4 inline-flex h-9 items-center rounded-[8px] border border-line-strong px-4 text-[13px] font-medium text-ink transition-colors hover:bg-surface"
              >
                Search all trains
              </button>
            </div>
          )}

          {status === "loading" && (
            <div className="space-y-3" aria-hidden>
              {[0, 1, 2].map((index) => (
                <div
                  key={index}
                  className="animate-pulse rounded-[14px] border border-line bg-white p-5 motion-reduce:animate-none"
                >
                  <div className="h-4 w-40 rounded bg-surface-2" />
                  <div className="mt-3 h-3 w-20 rounded bg-surface-2" />
                  <div className="mt-6 flex items-center justify-between gap-4">
                    <div className="h-5 w-24 rounded bg-surface-2" />
                    <div className="h-3 w-16 rounded bg-surface-2" />
                    <div className="h-5 w-24 rounded bg-surface-2" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {status === "error" && (
            <div className="rounded-[14px] border border-line bg-white px-5 py-8 text-center">
              <TriangleAlert
                className="mx-auto size-6 text-destructive"
                aria-hidden
              />
              <p className="mt-3 text-[15px] font-medium text-ink">
                We couldn&apos;t load the train list
              </p>
              <p className="mx-auto mt-1 max-w-[420px] text-[13px] text-ink-muted">
                {errorMessage}
              </p>
              <button
                type="button"
                onClick={() => setReloadToken((value) => value + 1)}
                className="mt-4 inline-flex h-9 items-center gap-2 rounded-[8px] border border-line-strong px-4 text-[13px] font-medium text-ink transition-colors hover:bg-surface"
              >
                <RotateCcw className="size-3.5" aria-hidden />
                Try again
              </button>
            </div>
          )}

          {status === "ready" && visible.length === 0 && (
            <div className="rounded-[14px] border border-line bg-white px-5 py-8">
              <TrainFront className="mx-auto size-6 text-ink-subtle" aria-hidden />
              <p className="mt-3 text-center text-[15px] font-medium text-ink">
                {filtered && results.length > 0
                  ? "No trains in those duration bands"
                  : "No trains on that route yet"}
              </p>
              <p className="mx-auto mt-1 max-w-[440px] text-center text-[13px] text-ink-muted">
                {filtered && results.length > 0
                  ? "Clear the duration filter to see every matching train."
                  : "The catalogue is still small. Try a station below, or browse every active train."}
              </p>

              {stationChips.length > 0 && !(filtered && results.length > 0) && (
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {stationChips.map((station) => (
                    <button
                      key={station.name}
                      type="button"
                      onClick={() => {
                        clearFilters()
                        commitSearch(station.name, "")
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong px-3 text-[12px] font-medium text-ink transition-colors hover:bg-surface"
                    >
                      From {formatStationName(station.name)}
                    </button>
                  ))}
                </div>
              )}

              <div className="mt-4 flex justify-center">
                {filtered && results.length > 0 ? (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex h-9 items-center rounded-[8px] bg-brand px-4 text-[13px] font-medium text-white transition-colors hover:bg-brand-dark"
                  >
                    Clear filters
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={searchEverything}
                    className="inline-flex h-9 items-center rounded-[8px] border border-line-strong px-4 text-[13px] font-medium text-ink transition-colors hover:bg-surface"
                  >
                    Search all trains
                  </button>
                )}
              </div>
            </div>
          )}

          {status === "ready" && visible.length > 0 && (
            <ul className="space-y-3">
              {visible.map((train) => (
                <li key={train.id}>
                  <TrainResultCard train={train} />
                </li>
              ))}
            </ul>
          )}

          {status === "ready" && results.length >= 50 && (
            <p className="mt-4 text-center text-[12px] text-ink-muted">
              Showing the 50 quickest matches. Narrow the route to see more.
            </p>
          )}
        </section>
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent
          showCloseButton={false}
          className="fixed inset-x-0 bottom-0 top-auto left-0 w-full max-w-none translate-x-0 translate-y-0 gap-0 rounded-2xl rounded-b-none border-t border-line bg-white p-0 sm:max-w-none"
        >
          <div aria-hidden className="flex justify-center pt-2.5 pb-1">
            <span className="h-1 w-10 rounded-full bg-line-strong" />
          </div>
          <form onSubmit={handleSheetSubmit} className="p-5 pt-2" noValidate>
            <DialogTitle className="text-[16px] font-medium text-ink">
              Edit search
            </DialogTitle>
            <DialogDescription className="mt-1 text-[12px] text-ink-muted">
              Station names are matched from the train catalogue.
            </DialogDescription>

            <div className="mt-4">
              <StationFields
                from={draft.from}
                to={draft.to}
                toError={sheetError ?? undefined}
                onFromChange={(value) => {
                  setDraft((current) => ({ ...current, from: value }))
                  if (sheetError) setSheetError(null)
                }}
                onToChange={(value) => {
                  setDraft((current) => ({ ...current, to: value }))
                  if (sheetError) setSheetError(null)
                }}
                onSwap={() =>
                  setDraft((current) => ({ from: current.to, to: current.from }))
                }
                idPrefix="sheet-search"
              />
            </div>

            <div className="mt-4 flex items-center gap-2">
              <button
                type="submit"
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-[10px] bg-brand px-4 text-[14px] font-medium text-white transition-colors hover:bg-brand-dark"
              >
                <Search className="size-4" aria-hidden />
                Show trains
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraft({ from: "", to: "" })
                  setSheetError(null)
                }}
                className="inline-flex h-11 items-center rounded-[10px] border border-line-strong px-4 text-[14px] font-medium text-ink transition-colors hover:bg-surface"
              >
                Reset
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
        <DialogContent
          showCloseButton={false}
          className="fixed inset-x-0 bottom-0 top-auto left-0 w-full max-w-none translate-x-0 translate-y-0 gap-0 rounded-2xl rounded-b-none border-t border-line bg-white p-0 sm:max-w-none"
        >
          <div aria-hidden className="flex justify-center pt-2.5 pb-1">
            <span className="h-1 w-10 rounded-full bg-line-strong" />
          </div>
          <div className="p-5 pt-2">
            <div className="flex items-center justify-between gap-2">
              <DialogTitle className="text-[16px] font-medium text-ink">
                Filters
              </DialogTitle>
              <button
                type="button"
                onClick={clearFilters}
                disabled={!filtered}
                className="text-[12px] font-medium text-brand disabled:text-ink-subtle"
              >
                Clear all
              </button>
            </div>
            <DialogDescription className="mt-1 text-[12px] text-ink-muted">
              Duration is the only facet the catalogue records today.
            </DialogDescription>

            <div className="mt-4">
              <DurationFilter
                counts={counts}
                selected={filters}
                onToggle={toggleFilter}
              />
            </div>

            <p className="mt-3 text-[12px] leading-relaxed text-ink-muted">
              Duration filters apply to the catalogue. Live seats and fares appear once
              you open a train.
            </p>
          </div>
          <div className="border-t border-line p-4">
            <button
              type="button"
              onClick={() => setFiltersOpen(false)}
              className="inline-flex h-11 w-full items-center justify-center rounded-[10px] bg-brand text-[14px] font-medium text-white transition-colors hover:bg-brand-dark"
            >
              {visible.length === 0
                ? "Show results"
                : `Show ${visible.length} ${visible.length === 1 ? "train" : "trains"}`}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={sortOpen} onOpenChange={setSortOpen}>
        <DialogContent
          showCloseButton={false}
          className="fixed inset-x-0 bottom-0 top-auto left-0 w-full max-w-none translate-x-0 translate-y-0 gap-0 rounded-2xl rounded-b-none border-t border-line bg-white p-0 sm:max-w-none"
        >
          <div aria-hidden className="flex justify-center pt-2.5 pb-1">
            <span className="h-1 w-10 rounded-full bg-line-strong" />
          </div>
          <div className="p-5 pt-2">
            <DialogTitle className="text-[16px] font-medium text-ink">
              Sort results
            </DialogTitle>
            <DialogDescription className="mt-1 text-[12px] text-ink-muted">
              Sorting happens on the server so shared links stay consistent.
            </DialogDescription>

            <div className="mt-3 space-y-1" role="radiogroup" aria-label="Sort by">
              {SORT_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2.5 text-[14px] text-ink transition-colors hover:bg-surface"
                >
                  <input
                    type="radio"
                    name="mobile-sort"
                    checked={sort === option.value}
                    onChange={() => {
                      changeSort(option.value)
                      setSortOpen(false)
                    }}
                    className="size-4 accent-brand"
                  />
                  {option.label}
                </label>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setSortOpen(false)}
              className="mt-3 inline-flex h-10 w-full items-center justify-center rounded-[10px] border border-line-strong text-[13px] font-medium text-ink transition-colors hover:bg-surface"
            >
              Cancel
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
