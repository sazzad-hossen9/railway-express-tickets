"use client"

import { useEffect, useState } from "react"
import {
  AlertCircle,
  ArrowRight,
  Check,
  Loader2,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  TrainFront,
  UserRound,
} from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ROLE_LABEL, type UserRole } from "@/lib/roles"
import {
  createTrain,
  deactivateTrain,
  listTrains,
  TrainApiError,
  updateTrain,
  type ApiValidationDetail,
  type TrainRecord,
} from "@/lib/trains"

/**
 * Train management for `counter_staff` and `admin`.
 *
 * The API is the authority: `counter_staff` only ever receives trains whose
 * `createdBy` is their own user id, and a direct request against someone else's
 * train answers `404`. The UI mirrors that by showing the creator on every row and
 * stating the scope in the banner above the table.
 */

const PAGE_SIZE = 10

type StatusFilter = "all" | "active" | "inactive"

interface ListQuery {
  q: string
  status: StatusFilter
}

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All trains" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
]

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
})

function formatDate(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? "—" : dateFormatter.format(date)
}

/** `390` → `6h 30m`; used in the table and the edit dialog summary. */
function formatDuration(totalMinutes: number | null): string {
  if (totalMinutes === null) return "—"
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours === 0) return `${minutes}m`
  if (minutes === 0) return `${hours}h`
  return `${hours}h ${minutes}m`
}

interface TrainFormValues {
  code: string
  name: string
  fromStation: string
  toStation: string
  durationMinutes: number
}

interface FieldErrors {
  code?: string
  name?: string
  fromStation?: string
  toStation?: string
  duration?: string
}

function statusToActive(status: StatusFilter): boolean | undefined {
  if (status === "active") return true
  if (status === "inactive") return false
  return undefined
}

function explainListError(error: unknown): string {
  if (error instanceof TrainApiError) {
    if (error.status === 401) return "Your session has expired. Sign in again to continue."
    if (error.status === 403) return "Your account does not have access to train management."
    return error.message
  }
  return "Couldn't reach the API. Check your connection, then retry."
}

function explainDeleteError(error: unknown): string {
  if (error instanceof TrainApiError) {
    if (error.status === 404) return "This train no longer exists or is not yours. Refresh the list."
    if (error.status === 401) return "Your session has expired. Sign in again to continue."
    if (error.status === 403) return "Your account is not allowed to change trains."
    return error.message
  }
  return "Couldn't reach the API. No change was made."
}

export function TrainsManager({
  currentUser,
}: Readonly<{ currentUser: { id: string; role: UserRole } }>) {
  const isAdmin = currentUser.role === "admin"

  const [searchInput, setSearchInput] = useState("")
  const [query, setQuery] = useState<ListQuery>({ q: "", status: "all" })
  const [reloadKey, setReloadKey] = useState(0)

  const [trains, setTrains] = useState<TrainRecord[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [listError, setListError] = useState<string | null>(null)
  const [moreError, setMoreError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<TrainRecord | null>(null)
  const [code, setCode] = useState("")
  const [name, setName] = useState("")
  const [fromStation, setFromStation] = useState("")
  const [toStation, setToStation] = useState("")
  const [durationHours, setDurationHours] = useState("")
  const [durationMinutesInput, setDurationMinutesInput] = useState("")
  const [active, setActive] = useState(true)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<TrainRecord | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    let cancelled = false

    listTrains({
      q: query.q || undefined,
      active: statusToActive(query.status),
      limit: PAGE_SIZE,
    })
      .then((result) => {
        if (cancelled) return
        setTrains(result.items)
        setNextCursor(result.nextCursor)
        setHasMore(result.hasMore)
        setLoading(false)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setListError(explainListError(error))
        setTrains([])
        setNextCursor(null)
        setHasMore(false)
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [query, reloadKey])

  function refresh() {
    setLoading(true)
    setReloadKey((key) => key + 1)
  }

  function applyQuery(next: Partial<ListQuery>) {
    setNotice(null)
    setLoading(true)
    setListError(null)
    setMoreError(null)
    setQuery((current) => ({ ...current, ...next }))
  }

  function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    applyQuery({ q: searchInput.trim() })
  }

  function clearFilters() {
    setSearchInput("")
    setNotice(null)
    setLoading(true)
    setListError(null)
    setMoreError(null)
    setQuery({ q: "", status: "all" })
  }

  async function loadMore() {
    if (!nextCursor || loadingMore) return

    setLoadingMore(true)
    setMoreError(null)

    try {
      const result = await listTrains({
        q: query.q || undefined,
        active: statusToActive(query.status),
        limit: PAGE_SIZE,
        cursor: nextCursor,
      })
      setTrains((current) => [...current, ...result.items])
      setNextCursor(result.nextCursor)
      setHasMore(result.hasMore)
    } catch (error) {
      setMoreError(explainListError(error))
    } finally {
      setLoadingMore(false)
    }
  }

  function openCreate() {
    setEditing(null)
    setCode("")
    setName("")
    setFromStation("")
    setToStation("")
    setDurationHours("")
    setDurationMinutesInput("")
    setActive(true)
    setFieldErrors({})
    setFormError(null)
    setFormOpen(true)
  }

  function openEdit(train: TrainRecord) {
    setEditing(train)
    setCode(train.code)
    setName(train.name)
    setFromStation(train.fromStation ?? "")
    setToStation(train.toStation ?? "")
    if (train.durationMinutes === null) {
      setDurationHours("")
      setDurationMinutesInput("")
    } else {
      setDurationHours(String(Math.floor(train.durationMinutes / 60)))
      setDurationMinutesInput(String(train.durationMinutes % 60))
    }
    setActive(train.active)
    setFieldErrors({})
    setFormError(null)
    setFormOpen(true)
  }

  function closeForm() {
    if (saving) return
    setFormOpen(false)
    setFormError(null)
    setFieldErrors({})
  }

  function validateForm(): TrainFormValues | null {
    const next: FieldErrors = {}
    const trimmedCode = code.trim()
    const trimmedName = name.trim()
    const trimmedFrom = fromStation.trim()
    const trimmedTo = toStation.trim()
    const hoursRaw = durationHours.trim()
    const minutesRaw = durationMinutesInput.trim()
    const hours = hoursRaw === "" ? 0 : Number(hoursRaw)
    const minutes = minutesRaw === "" ? 0 : Number(minutesRaw)

    if (!trimmedCode) next.code = "Train code is required."
    else if (trimmedCode.length > 10) next.code = "Use at most 10 characters."
    else if (!/^[A-Za-z0-9-]+$/.test(trimmedCode)) next.code = "Use only letters, digits and dashes."

    if (trimmedName.length < 2) next.name = "Train name must be at least 2 characters."
    else if (trimmedName.length > 80) next.name = "Train name must be at most 80 characters."

    if (trimmedFrom.length < 2) next.fromStation = "From station must be at least 2 characters."
    else if (trimmedFrom.length > 60) next.fromStation = "From station must be at most 60 characters."

    if (trimmedTo.length < 2) next.toStation = "To station must be at least 2 characters."
    else if (trimmedTo.length > 60) next.toStation = "To station must be at most 60 characters."
    else if (
      trimmedFrom.length >= 2 &&
      trimmedFrom.toLowerCase() === trimmedTo.toLowerCase()
    ) {
      next.toStation = "From and To stations must be different."
    }

    let total: number | null = null
    if (
      (hoursRaw !== "" && !/^\d{1,2}$/.test(hoursRaw)) ||
      (minutesRaw !== "" && !/^\d{1,2}$/.test(minutesRaw))
    ) {
      next.duration = "Enter whole numbers for hours and minutes."
    } else if (minutes > 59) {
      next.duration = "Minutes must be between 0 and 59."
    } else if (hours > 48 || hours * 60 + minutes > 2880) {
      next.duration = "Duration must be at most 48 hours."
    } else if (hours * 60 + minutes < 1) {
      next.duration = "Duration must be at least 1 minute."
    } else {
      total = hours * 60 + minutes
    }

    setFieldErrors(next)
    if (!total || next.code || next.name || next.fromStation || next.toStation || next.duration) {
      return null
    }

    return {
      code: trimmedCode.toUpperCase(),
      name: trimmedName,
      fromStation: trimmedFrom,
      toStation: trimmedTo,
      durationMinutes: total,
    }
  }

  function applyFormApiError(error: unknown) {
    if (!(error instanceof TrainApiError)) {
      setFormError("Couldn't reach the API. No change was made.")
      return
    }

    if (error.code === "VALIDATION_ERROR" && Array.isArray(error.details)) {
      const next: FieldErrors = {}
      let other: string | null = null

      for (const detail of error.details as ApiValidationDetail[]) {
        if (detail.path === "code" && detail.message) next.code = detail.message
        else if (detail.path === "name" && detail.message) next.name = detail.message
        else if (detail.path === "fromStation" && detail.message) next.fromStation = detail.message
        else if (detail.path === "toStation" && detail.message) next.toStation = detail.message
        else if (detail.path === "durationMinutes" && detail.message) next.duration = detail.message
        else if (detail.message) other = detail.message
      }

      const hasFieldError =
        next.code || next.name || next.fromStation || next.toStation || next.duration
      if (hasFieldError) setFieldErrors(next)
      if (other || !hasFieldError) setFormError(other ?? error.message)
      else setFormError(null)
      return
    }

    if (error.status === 401) {
      setFormError("Your session has expired. Sign in again.")
    } else if (error.status === 403) {
      setFormError("Your account is not allowed to change trains.")
    } else if (error.status === 404) {
      setFormError("This train no longer exists or is not yours. Refresh the list.")
    } else if (error.status === 409) {
      setFieldErrors((current) => ({ ...current, code: error.message }))
      setFormError(error.message)
    } else {
      setFormError(error.message)
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    const values = validateForm()
    if (!values) return

    setSaving(true)
    setFormError(null)

    try {
      if (editing) {
        const updated = await updateTrain(editing.id, {
          code: values.code,
          name: values.name,
          fromStation: values.fromStation,
          toStation: values.toStation,
          durationMinutes: values.durationMinutes,
          active,
        })
        setFormOpen(false)
        setNotice(`Updated ${updated.code} · ${updated.name}.`)
      } else {
        const created = await createTrain({
          code: values.code,
          name: values.name,
          fromStation: values.fromStation,
          toStation: values.toStation,
          durationMinutes: values.durationMinutes,
          active,
        })
        setFormOpen(false)
        setNotice(`Added ${created.code} · ${created.name}.`)
      }
      setEditing(null)
      refresh()
    } catch (error) {
      applyFormApiError(error)
    } finally {
      setSaving(false)
    }
  }

  function openDelete(train: TrainRecord) {
    setDeleteError(null)
    setDeleteTarget(train)
  }

  function closeDelete() {
    if (deleting) return
    setDeleteTarget(null)
    setDeleteError(null)
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return

    const target = deleteTarget
    setDeleting(true)
    setDeleteError(null)

    try {
      const updated = await deactivateTrain(target.id)
      setTrains((current) =>
        query.status === "active"
          ? current.filter((train) => train.id !== updated.id)
          : current.map((train) => (train.id === updated.id ? updated : train)),
      )
      setDeleteTarget(null)
      setNotice(
        `Deactivated ${updated.code} · ${updated.name}. It stays in the catalogue, marked inactive.`,
      )
    } catch (error) {
      setDeleteError(explainDeleteError(error))
    } finally {
      setDeleting(false)
    }
  }

  const filtersActive = query.q !== "" || query.status !== "all"

  return (
    <div className="max-w-[1100px]">
      <header>
        <p className="text-[12px] font-medium tracking-[0.12em] text-brand uppercase">
          Catalogue · {isAdmin ? "Admin" : "Operator"}
        </p>
        <h1 className="mt-2 text-[28px] leading-[1.15] font-medium tracking-[-0.02em] text-ink lg:text-[34px]">
          Trains
        </h1>
        <p className="mt-3 max-w-[660px] text-[15px] leading-relaxed text-ink-muted">
          {isAdmin
            ? "Every train in the catalogue. Add a train, rename it, or deactivate one that should no longer run."
            : "Add trains and manage the ones you created. Each train records who created it, and other operators' trains are not shown here."}
        </p>
      </header>

      <Alert className="mt-6 border-brand-line bg-brand-tint text-brand-deep">
        <ShieldCheck />
        <AlertTitle>{isAdmin ? "Administrator access" : "Operator access"}</AlertTitle>
        <AlertDescription className="text-brand-deep/85">
          {isAdmin
            ? "You can create, edit and deactivate every train, including older records that have no recorded creator. Every change is audited by the API."
            : "You can add trains and edit or deactivate only the trains you created. Requests for anyone else's train answer 404, as if it did not exist."}
        </AlertDescription>
      </Alert>

      <section className="mt-4 overflow-hidden rounded-[14px] border border-line bg-white">
        <div className="border-b border-line p-4 sm:p-5">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
            <form onSubmit={handleSearch} className="flex min-w-0 flex-1 flex-col gap-2.5 sm:flex-row">
              <div className="relative min-w-0 flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-subtle"
                  aria-hidden
                />
                <label htmlFor="train-search" className="sr-only">
                  Search trains
                </label>
                <Input
                  id="train-search"
                  type="search"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Search by code, name or station"
                  className="h-10 rounded-[10px] border-line-strong bg-white pr-3 pl-9 text-[14px] text-ink placeholder:text-ink-subtle focus-visible:border-brand focus-visible:ring-brand/15"
                />
              </div>
              <Button
                type="submit"
                className="h-10 shrink-0 rounded-[10px] bg-brand px-4 text-[13px] font-medium text-white hover:bg-brand-dark"
              >
                Search
              </Button>
            </form>

            <Button
              type="button"
              onClick={openCreate}
              className="h-10 shrink-0 rounded-[10px] bg-ink px-4 text-[13px] font-medium text-white hover:bg-ink/85"
            >
              <Plus aria-hidden />
              Add train
            </Button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {STATUS_FILTERS.map((filter) => {
              const selected = query.status === filter.value
              return (
                <button
                  key={filter.value}
                  type="button"
                  onClick={() => {
                    applyQuery({ status: filter.value })
                  }}
                  aria-pressed={selected}
                  className={`rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors ${
                    selected
                      ? "border-brand-deep bg-brand-deep text-white"
                      : "border-line bg-white text-ink-muted hover:border-line-strong hover:text-ink"
                  }`}
                >
                  {filter.label}
                </button>
              )
            })}
          </div>
        </div>

        {notice && (
          <div className="border-b border-line px-4 py-3 sm:px-5">
            <Alert role="status" className="border-brand-line bg-brand-tint text-brand-deep">
              <Check />
              <AlertDescription className="text-brand-deep/90">{notice}</AlertDescription>
            </Alert>
          </div>
        )}

        {loading ? (
          <div className="divide-y divide-line" aria-busy="true" aria-live="polite">
            <span className="sr-only">Loading trains…</span>
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex items-center gap-4 px-4 py-4 sm:px-5">
                <span className="h-5 w-12 animate-pulse rounded bg-surface-2 motion-reduce:animate-none" />
                <div className="flex-1 space-y-2">
                  <span className="block h-3 w-44 animate-pulse rounded bg-surface-2 motion-reduce:animate-none" />
                  <span className="block h-3 w-28 animate-pulse rounded bg-surface-2 motion-reduce:animate-none" />
                </div>
                <span className="hidden h-5 w-16 animate-pulse rounded-full bg-surface-2 motion-reduce:animate-none sm:block" />
              </div>
            ))}
          </div>
        ) : listError ? (
          <div className="px-5 py-10 text-center">
            <span className="mx-auto grid size-11 place-items-center rounded-full bg-destructive/8 text-destructive">
              <AlertCircle className="size-5" aria-hidden />
            </span>
            <h2 className="mt-3 text-[15px] font-medium text-ink">Trains couldn&apos;t be loaded</h2>
            <p className="mx-auto mt-1.5 max-w-[460px] text-[13px] leading-relaxed text-ink-muted">
              {listError}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={refresh}
              className="mt-4 h-10 rounded-[10px] border-line-strong px-4 text-[13px]"
            >
              Retry
            </Button>
          </div>
        ) : trains.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <span className="mx-auto grid size-11 place-items-center rounded-full bg-surface text-ink-muted">
              <TrainFront className="size-5" aria-hidden />
            </span>
            <h2 className="mt-3 text-[15px] font-medium text-ink">
              {filtersActive ? "No trains match" : "No trains yet"}
            </h2>
            <p className="mx-auto mt-1.5 max-w-[420px] text-[13px] leading-relaxed text-ink-muted">
              {filtersActive
                ? "Try another search term or clear the filters."
                : isAdmin
                  ? "Add the first train to start building the running catalogue."
                  : "Add the first train you operate. It will be recorded under your account."}
            </p>
            {filtersActive ? (
              <Button
                type="button"
                variant="outline"
                onClick={clearFilters}
                className="mt-4 h-10 rounded-[10px] border-line-strong px-4 text-[13px]"
              >
                Clear filters
              </Button>
            ) : (
              <Button
                type="button"
                onClick={openCreate}
                className="mt-4 h-10 rounded-[10px] bg-brand px-4 text-[13px] font-medium text-white hover:bg-brand-dark"
              >
                <Plus aria-hidden />
                Add train
              </Button>
            )}
          </div>
        ) : (
          <>
            <Table>
              <TableCaption className="sr-only">Trains in the catalogue</TableCaption>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="h-10 px-4 text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase sm:px-5">
                    Train
                  </TableHead>
                  <TableHead className="h-10 px-3 text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase">
                    Route
                  </TableHead>
                  <TableHead className="h-10 px-3 text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase">
                    Status
                  </TableHead>
                  <TableHead className="h-10 px-3 text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase">
                    Created by
                  </TableHead>
                  <TableHead className="h-10 px-3 text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase">
                    Created
                  </TableHead>
                  <TableHead className="h-10 px-3 text-right text-[11px] font-semibold tracking-[0.08em] text-ink-muted uppercase sm:pr-5">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {trains.map((train) => (
                  <TableRow key={train.id} className="hover:bg-surface/60">
                    <TableCell className="px-4 py-3.5 sm:px-5">
                      <div className="flex items-center gap-2.5">
                        <Badge
                          variant="outline"
                          className="h-6 rounded-md border-line-strong bg-surface px-2 font-mono text-[12px] font-semibold text-ink"
                        >
                          {train.code}
                        </Badge>
                        <span className="text-[14px] font-medium text-ink">{train.name}</span>
                      </div>
                    </TableCell>
                    <TableCell className="px-3 py-3.5">
                      {train.fromStation && train.toStation ? (
                        <div className="min-w-0">
                          <p className="flex items-center gap-1 text-[13px] font-medium text-ink">
                            <span className="max-w-[110px] truncate">{train.fromStation}</span>
                            <ArrowRight className="size-3 shrink-0 text-ink-subtle" aria-hidden />
                            <span className="max-w-[110px] truncate">{train.toStation}</span>
                          </p>
                          <p className="mt-0.5 text-[12px] text-ink-muted">
                            {train.durationMinutes === null
                              ? "Duration not set"
                              : `${formatDuration(train.durationMinutes)} journey`}
                          </p>
                        </div>
                      ) : (
                        <div>
                          <p className="text-[13px] font-medium text-ink-muted">Not set</p>
                          <p className="mt-0.5 text-[12px] text-ink-subtle">Edit to add route</p>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="px-3 py-3.5">
                      <Badge
                        variant="outline"
                        className={`h-6 rounded-full px-2.5 text-[11px] font-medium ${
                          train.active
                            ? "border-brand-line bg-brand-tint text-brand-deep"
                            : "border-line bg-surface text-ink-muted"
                        }`}
                      >
                        <span
                          aria-hidden
                          className={`size-1.5 rounded-full ${train.active ? "bg-brand" : "bg-ink-subtle"}`}
                        />
                        {train.active ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-[220px] px-3 py-3.5">
                      {train.createdBy ? (
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
                            <UserRound className="size-3.5 shrink-0 text-ink-muted" aria-hidden />
                            <span className="truncate">{train.createdBy.name || "Unnamed user"}</span>
                          </p>
                          <p
                            className="mt-0.5 truncate text-[12px] text-ink-muted"
                            title={`${train.createdBy.email} · ${ROLE_LABEL[train.createdBy.role]}`}
                          >
                            {ROLE_LABEL[train.createdBy.role]} · {train.createdBy.email}
                          </p>
                        </div>
                      ) : (
                        <div>
                          <p className="text-[13px] font-medium text-ink-muted">Legacy record</p>
                          <p className="mt-0.5 text-[12px] text-ink-subtle">
                            Created before creators were recorded
                          </p>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="px-3 py-3.5 text-[13px] whitespace-nowrap text-ink-muted">
                      {formatDate(train.createdAt)}
                    </TableCell>
                    <TableCell className="px-3 py-3.5 text-right sm:pr-5">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => openEdit(train)}
                          className="h-8 rounded-lg border-line-strong px-2.5 text-[12px] text-ink"
                        >
                          <Pencil aria-hidden />
                          Edit
                        </Button>
                        {train.active && (
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => openDelete(train)}
                            className="h-8 rounded-lg px-2.5 text-[12px] text-destructive hover:bg-destructive/8 hover:text-destructive"
                          >
                            Deactivate
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <div className="flex flex-col gap-3 border-t border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <p className="text-[12px] text-ink-muted">
                Showing {trains.length} {trains.length === 1 ? "train" : "trains"}
                {hasMore ? " · more available" : ""}
              </p>
              {hasMore && (
                <div className="flex flex-col items-start gap-1 sm:items-end">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={loadMore}
                    disabled={loadingMore}
                    className="h-9 rounded-lg border-line-strong px-3.5 text-[12px]"
                  >
                    {loadingMore && <Loader2 className="animate-spin" aria-hidden />}
                    {loadingMore ? "Loading…" : "Load more"}
                  </Button>
                  {moreError && (
                    <p role="alert" className="text-[12px] text-destructive">
                      {moreError}
                    </p>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {/* Create / edit dialog */}
      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          if (open) setFormOpen(true)
          else closeForm()
        }}
      >
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle className="text-[17px]">
              {editing ? "Edit train" : "Add a train"}
            </DialogTitle>
            <DialogDescription className="text-[13px] leading-relaxed">
              {editing
                ? "Changes are saved to the catalogue immediately and recorded in the audit log."
                : "The train is saved under your account, so you can edit or deactivate it later."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} noValidate className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="train-code" className="text-[13px] text-ink">
                Train code
              </Label>
              <Input
                id="train-code"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value)
                  if (fieldErrors.code) setFieldErrors((current) => ({ ...current, code: undefined }))
                }}
                placeholder="e.g. 701"
                maxLength={10}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={Boolean(fieldErrors.code)}
                aria-describedby={fieldErrors.code ? "train-code-error" : "train-code-help"}
                className="h-10 rounded-[10px] border-line-strong bg-white px-3 font-mono text-[14px] uppercase text-ink placeholder:font-sans placeholder:normal-case placeholder:text-ink-subtle focus-visible:border-brand focus-visible:ring-brand/15 aria-invalid:border-destructive"
              />
              {fieldErrors.code ? (
                <p id="train-code-error" role="alert" className="text-[12px] text-destructive">
                  {fieldErrors.code}
                </p>
              ) : (
                <p id="train-code-help" className="text-[12px] text-ink-muted">
                  Up to 10 characters: letters, digits or dashes. Saved in uppercase.
                </p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="train-name" className="text-[13px] text-ink">
                Train name
              </Label>
              <Input
                id="train-name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value)
                  if (fieldErrors.name) setFieldErrors((current) => ({ ...current, name: undefined }))
                }}
                placeholder="e.g. Suborno Express"
                maxLength={80}
                autoComplete="off"
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? "train-name-error" : "train-name-help"}
                className="h-10 rounded-[10px] border-line-strong bg-white px-3 text-[14px] text-ink placeholder:text-ink-subtle focus-visible:border-brand focus-visible:ring-brand/15 aria-invalid:border-destructive"
              />
              {fieldErrors.name ? (
                <p id="train-name-error" role="alert" className="text-[12px] text-destructive">
                  {fieldErrors.name}
                </p>
              ) : (
                <p id="train-name-help" className="text-[12px] text-ink-muted">
                  2 to 80 characters, as it should appear on tickets and search.
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="train-from" className="text-[13px] text-ink">
                  From station
                </Label>
                <Input
                  id="train-from"
                  value={fromStation}
                  onChange={(event) => {
                    setFromStation(event.target.value)
                    if (fieldErrors.fromStation || fieldErrors.toStation) {
                      setFieldErrors((current) => ({
                        ...current,
                        fromStation: undefined,
                        toStation: undefined,
                      }))
                    }
                  }}
                  placeholder="e.g. Dhaka"
                  maxLength={60}
                  autoComplete="off"
                  aria-invalid={Boolean(fieldErrors.fromStation)}
                  aria-describedby={fieldErrors.fromStation ? "train-from-error" : undefined}
                  className="h-10 rounded-[10px] border-line-strong bg-white px-3 text-[14px] text-ink placeholder:text-ink-subtle focus-visible:border-brand focus-visible:ring-brand/15 aria-invalid:border-destructive"
                />
                {fieldErrors.fromStation && (
                  <p id="train-from-error" role="alert" className="text-[12px] text-destructive">
                    {fieldErrors.fromStation}
                  </p>
                )}
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="train-to" className="text-[13px] text-ink">
                  To station
                </Label>
                <Input
                  id="train-to"
                  value={toStation}
                  onChange={(event) => {
                    setToStation(event.target.value)
                    if (fieldErrors.toStation) {
                      setFieldErrors((current) => ({ ...current, toStation: undefined }))
                    }
                  }}
                  placeholder="e.g. Chattogram"
                  maxLength={60}
                  autoComplete="off"
                  aria-invalid={Boolean(fieldErrors.toStation)}
                  aria-describedby={fieldErrors.toStation ? "train-to-error" : undefined}
                  className="h-10 rounded-[10px] border-line-strong bg-white px-3 text-[14px] text-ink placeholder:text-ink-subtle focus-visible:border-brand focus-visible:ring-brand/15 aria-invalid:border-destructive"
                />
                {fieldErrors.toStation && (
                  <p id="train-to-error" role="alert" className="text-[12px] text-destructive">
                    {fieldErrors.toStation}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-1.5">
              <p className="text-[13px] font-medium text-ink">Journey duration</p>
              <div className="flex items-start gap-2.5">
                <div className="min-w-0 flex-1">
                  <Label
                    htmlFor="train-hours"
                    className="mb-1 text-[11px] font-medium tracking-[0.06em] text-ink-muted uppercase"
                  >
                    Hours
                  </Label>
                  <Input
                    id="train-hours"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={durationHours}
                    onChange={(event) => {
                      setDurationHours(event.target.value)
                      if (fieldErrors.duration) {
                        setFieldErrors((current) => ({ ...current, duration: undefined }))
                      }
                    }}
                    placeholder="6"
                    maxLength={2}
                    autoComplete="off"
                    aria-invalid={Boolean(fieldErrors.duration)}
                    aria-describedby={fieldErrors.duration ? "train-duration-error" : "train-duration-help"}
                    className="h-10 rounded-[10px] border-line-strong bg-white px-3 text-[14px] text-ink placeholder:text-ink-subtle focus-visible:border-brand focus-visible:ring-brand/15 aria-invalid:border-destructive"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <Label
                    htmlFor="train-minutes"
                    className="mb-1 text-[11px] font-medium tracking-[0.06em] text-ink-muted uppercase"
                  >
                    Minutes
                  </Label>
                  <Input
                    id="train-minutes"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={durationMinutesInput}
                    onChange={(event) => {
                      setDurationMinutesInput(event.target.value)
                      if (fieldErrors.duration) {
                        setFieldErrors((current) => ({ ...current, duration: undefined }))
                      }
                    }}
                    placeholder="30"
                    maxLength={2}
                    autoComplete="off"
                    aria-invalid={Boolean(fieldErrors.duration)}
                    aria-describedby={fieldErrors.duration ? "train-duration-error" : "train-duration-help"}
                    className="h-10 rounded-[10px] border-line-strong bg-white px-3 text-[14px] text-ink placeholder:text-ink-subtle focus-visible:border-brand focus-visible:ring-brand/15 aria-invalid:border-destructive"
                  />
                </div>
              </div>
              {fieldErrors.duration ? (
                <p id="train-duration-error" role="alert" className="text-[12px] text-destructive">
                  {fieldErrors.duration}
                </p>
              ) : (
                <p id="train-duration-help" className="text-[12px] text-ink-muted">
                  Total journey time, e.g. 6 hours 30 minutes.
                </p>
              )}
            </div>

            <div className="flex items-start justify-between gap-4 rounded-[10px] border border-line bg-surface/60 px-3.5 py-3">
              <div className="min-w-0">
                <Label htmlFor="train-active" className="text-[13px] text-ink">
                  Active
                </Label>
                <p className="mt-1 text-[12px] leading-relaxed text-ink-muted">
                  Inactive trains stay in the catalogue but should not be used for new schedules
                  or shown in search.
                </p>
              </div>
              <Switch
                id="train-active"
                checked={active}
                onCheckedChange={(checked) => setActive(checked)}
                className="mt-0.5 data-checked:bg-brand"
              />
            </div>

            {formError && (
              <Alert variant="destructive" className="border-destructive/25 bg-destructive/5">
                <AlertCircle />
                <AlertTitle>Couldn&apos;t save the train</AlertTitle>
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}

            <DialogFooter className="-mx-4 -mb-4 mt-0">
              <Button
                type="button"
                variant="outline"
                onClick={closeForm}
                disabled={saving}
                className="h-10 rounded-[10px] border-line-strong px-4 text-[13px]"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="h-10 rounded-[10px] bg-brand px-4 text-[13px] font-medium text-white hover:bg-brand-dark"
              >
                {saving && <Loader2 className="animate-spin" aria-hidden />}
                {saving ? "Saving…" : editing ? "Save changes" : "Create train"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Deactivate confirmation dialog */}
      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) closeDelete()
        }}
      >
        <DialogContent className="sm:max-w-[430px]">
          <DialogHeader>
            <DialogTitle className="text-[17px]">Deactivate train?</DialogTitle>
            <DialogDescription className="text-[13px] leading-relaxed">
              {deleteTarget ? (
                <>
                  <span className="font-mono font-semibold text-ink">{deleteTarget.code}</span>
                  {" · "}
                  <span className="font-medium text-ink">{deleteTarget.name}</span> will be marked
                  inactive. It stays in the catalogue and can be reactivated by editing it later;
                  it is not permanently deleted.
                </>
              ) : (
                ""
              )}
            </DialogDescription>
          </DialogHeader>

          {deleteError && (
            <Alert variant="destructive" className="border-destructive/25 bg-destructive/5">
              <AlertCircle />
              <AlertTitle>Couldn&apos;t deactivate</AlertTitle>
              <AlertDescription>{deleteError}</AlertDescription>
            </Alert>
          )}

          <DialogFooter className="-mx-4 -mb-4">
            <Button
              type="button"
              variant="outline"
              onClick={closeDelete}
              disabled={deleting}
              className="h-10 rounded-[10px] border-line-strong px-4 text-[13px]"
            >
              Keep active
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={confirmDelete}
              disabled={deleting}
              className="h-10 rounded-[10px] bg-red-600 px-4 text-[13px] font-medium text-white hover:bg-red-700"
            >
              {deleting && <Loader2 className="animate-spin" aria-hidden />}
              {deleting ? "Deactivating…" : "Deactivate train"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
