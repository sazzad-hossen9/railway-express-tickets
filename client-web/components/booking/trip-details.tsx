"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useRef, useState } from "react"
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Info,
  Loader2,
  RefreshCw,
  TriangleAlert,
} from "lucide-react"

import { useSession } from "@/components/auth/session-provider"
import { BookingStepper } from "@/components/booking/booking-stepper"
import { draftFromTrip, saveBookingDraft, type DraftSeat } from "@/lib/booking-draft"
import { formatDurationMinutes } from "@/lib/duration"
import {
  addDaysIso,
  arrivalDayOffset,
  dhakaTodayIso,
  formatBdt,
  formatClock,
  formatServiceDate,
  formatStationName,
  getSeatMap,
  getTripForTrain,
  serviceDateChip,
  type SeatMap,
  type SeatMapSeat,
  type Trip,
  type TripClassCode,
} from "@/lib/trips"
import { cn } from "@/lib/utils"

const MAX_SEATS = 6
const DATE_STRIP_DAYS = 14

function closedMessage(trip: Trip): string {
  if (trip.status === "CANCELLED") return "This trip was cancelled by the operator."
  if (trip.status !== "SCHEDULED") return "This trip is no longer open for booking."
  return "Booking closes 30 minutes before departure. Pick a later date to book."
}

function seatTone(seat: SeatMapSeat, selected: boolean): string {
  if (selected) {
    return "border-brand bg-brand text-white shadow-[0_2px_6px_rgba(11,90,57,0.25)]"
  }
  if (seat.status === "BOOKED") {
    return "cursor-not-allowed border-line bg-surface-2 text-ink-subtle line-through"
  }
  if (seat.status === "RESERVED") {
    return "cursor-not-allowed border-gold/50 bg-[#fdf6e7] text-[#8a6419]"
  }
  return "border-line-strong bg-white text-ink hover:border-brand hover:bg-brand-tint"
}

function seatStatusLabel(seat: SeatMapSeat, selected: boolean): string {
  if (selected) return "your seat"
  if (seat.status === "BOOKED") return "booked"
  if (seat.status === "RESERVED") return "held"
  return "available"
}

function SeatButton({
  seat,
  coachCode,
  selected,
  onToggle,
}: Readonly<{
  seat: SeatMapSeat
  coachCode: string
  selected: boolean
  onToggle: (seat: SeatMapSeat, coachCode: string) => void
}>) {
  const disabled = seat.status !== "AVAILABLE" && !selected

  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      aria-label={`Seat ${coachCode}-${seat.label}, ${seatStatusLabel(seat, selected)}`}
      onClick={() => onToggle(seat, coachCode)}
      className={cn(
        "grid size-8 place-items-center rounded-[7px] border text-[10px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-brand/30 focus-visible:outline-none sm:size-9 sm:text-[11px]",
        seatTone(seat, selected),
      )}
    >
      {seat.label}
    </button>
  )
}

export function TripDetails({
  trainId,
  initialDate,
  initialTrip,
}: Readonly<{
  trainId: string
  initialDate: string
  initialTrip: Trip
}>) {
  const router = useRouter()
  const { status: sessionStatus, user } = useSession()

  const [selectedDate, setSelectedDate] = useState(initialDate)
  const [trip, setTrip] = useState<Trip | null>(initialTrip)
  const [tripLoading, setTripLoading] = useState(false)
  const [tripError, setTripError] = useState<string | null>(null)
  const [tripReload, setTripReload] = useState(0)

  const [selectedClass, setSelectedClass] = useState<TripClassCode>(
    initialTrip.classes[0]?.classCode ?? "SNIGDHA",
  )
  const [seatMap, setSeatMap] = useState<SeatMap | null>(null)
  const [seatMapLoading, setSeatMapLoading] = useState(true)
  const [seatMapError, setSeatMapError] = useState<string | null>(null)
  const [seatMapReload, setSeatMapReload] = useState(0)
  const [activeCoach, setActiveCoach] = useState<string | null>(null)

  const [selectedSeats, setSelectedSeats] = useState<DraftSeat[]>([])
  const [notice, setNotice] = useState<string | null>(null)

  const initialDateRef = useRef(initialTrip.serviceDate)
  const initialTripRef = useRef(initialTrip)

  const dateOptions = useMemo(() => {
    const today = dhakaTodayIso()
    const dates = Array.from({ length: DATE_STRIP_DAYS }, (_, index) =>
      addDaysIso(today, index),
    )
    if (!dates.includes(selectedDate)) dates.unshift(selectedDate)
    return dates
  }, [selectedDate])

  // Date changes refetch the trip; the first date is already server-rendered.
  useEffect(() => {
    const controller = new AbortController()

    function load() {
      if (selectedDate === initialDateRef.current && tripReload === 0) {
        setTrip(initialTripRef.current)
        setTripError(null)
        setTripLoading(false)
        return
      }

      setTripLoading(true)
      setTripError(null)

      getTripForTrain(trainId, selectedDate, controller.signal)
        .then((next) => {
          if (controller.signal.aborted) return
          setTrip(next)
          setSelectedClass((current) =>
            next.classes.some((item) => item.classCode === current)
              ? current
              : (next.classes[0]?.classCode ?? current),
          )
          setSelectedSeats([])
          setActiveCoach(null)
          setNotice(null)
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return
          setTrip(null)
          setTripError(
            error instanceof Error ? error.message : "We couldn't load that date. Try again.",
          )
        })
        .finally(() => {
          if (!controller.signal.aborted) setTripLoading(false)
        })
    }

    load()
    return () => controller.abort()
  }, [selectedDate, trainId, tripReload])

  const tripId = trip?.tripId ?? null

  // The seat map is authoritative for availability, so it reloads whenever the trip
  // or class changes and drops any selected seat that is no longer available.
  useEffect(() => {
    const activeTripId = tripId
    const activeClass = selectedClass
    if (!activeTripId || !activeClass) return

    const controller = new AbortController()

    function load(id: string, classCode: TripClassCode) {
      setSeatMapLoading(true)
      setSeatMapError(null)

      getSeatMap(id, classCode, controller.signal)
        .then((map) => {
          if (controller.signal.aborted) return
          setSeatMap(map)
          setActiveCoach((current) =>
            map.coaches.some((coach) => coach.code === current)
              ? current
              : (map.coaches[0]?.code ?? null),
          )

          const stillAvailable = new Set(
            map.coaches
              .flatMap((coach) => coach.seats)
              .filter((seat) => seat.status === "AVAILABLE")
              .map((seat) => seat.seatId),
          )
          setSelectedSeats((current) =>
            current.filter((seat) => stillAvailable.has(seat.seatId)),
          )
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return
          setSeatMap(null)
          setSeatMapError(
            error instanceof Error ? error.message : "The seat map couldn't be loaded.",
          )
        })
        .finally(() => {
          if (!controller.signal.aborted) setSeatMapLoading(false)
        })
    }

    load(activeTripId, activeClass)
    return () => controller.abort()
  }, [tripId, selectedClass, seatMapReload])

  const selectedClassInfo = trip?.classes.find((item) => item.classCode === selectedClass)
  const totalPoisha = (selectedClassInfo?.farePoisha ?? 0) * selectedSeats.length
  const activeCoachData =
    seatMap?.coaches.find((coach) => coach.code === activeCoach) ?? seatMap?.coaches[0]

  const changeDate = (nextDate: string) => {
    if (nextDate === selectedDate) return
    setSelectedDate(nextDate)
    setSelectedSeats([])
    setNotice(null)
    window.history.replaceState(
      null,
      "",
      `/trains/${trainId}?date=${encodeURIComponent(nextDate)}`,
    )
  }

  const selectClass = (classCode: TripClassCode) => {
    if (classCode === selectedClass) return
    setSelectedClass(classCode)
    setSelectedSeats([])
    setActiveCoach(null)
    setNotice(null)
  }

  const toggleSeat = (seat: SeatMapSeat, coachCode: string) => {
    if (!trip?.bookable) return
    if (seat.status !== "AVAILABLE") return

    const exists = selectedSeats.some((item) => item.seatId === seat.seatId)
    if (exists) {
      setSelectedSeats((current) => current.filter((item) => item.seatId !== seat.seatId))
      setNotice(null)
      return
    }

    if (selectedSeats.length >= MAX_SEATS) {
      setNotice(`You can pick up to ${MAX_SEATS} seats in one booking.`)
      return
    }

    setNotice(null)
    setSelectedSeats((current) => [
      ...current,
      {
        seatId: seat.seatId,
        label: `${coachCode}-${seat.label}`,
        coachCode,
      },
    ])
  }

  const continueToPassengers = () => {
    if (!trip || !selectedClass || selectedSeats.length === 0) return

    saveBookingDraft(
      draftFromTrip(trip, selectedClass, selectedSeats, {
        email: user?.email ?? "",
        phone: "",
      }),
    )

    if (sessionStatus === "authenticated") {
      router.push("/bookings/new")
    } else {
      router.push(`/sign-in?next=${encodeURIComponent("/bookings/new")}`)
    }
  }

  const continueDisabled =
    !trip?.bookable ||
    selectedSeats.length === 0 ||
    seatMapLoading ||
    sessionStatus === "loading"

  const continueLabel =
    selectedSeats.length === 0
      ? "Select a seat to continue"
      : `Continue with ${selectedSeats.length} ${selectedSeats.length === 1 ? "seat" : "seats"}`

  return (
    <div className="min-h-[70vh] bg-surface/60 pb-28 lg:pb-12">
      <BookingStepper current={1} />

      <div className="mx-auto w-full max-w-[1240px] px-4 pt-5 sm:px-6 lg:pt-8">
        <Link
          href="/search"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-brand transition-colors hover:text-brand-dark"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          Back to search
        </Link>

        <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_336px] lg:items-start">
          <div className="min-w-0 space-y-5">
            {/* Date strip */}
            <section aria-label="Choose a travel date" className="rounded-[14px] border border-line bg-white p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <CalendarDays className="size-4 text-brand" aria-hidden />
                <h1 className="text-[15px] font-medium text-ink">When are you travelling?</h1>
              </div>
              <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                {dateOptions.map((date) => {
                  const chip = serviceDateChip(date)
                  const active = date === selectedDate
                  const isToday = date === dhakaTodayIso()
                  return (
                    <button
                      key={date}
                      type="button"
                      aria-pressed={active}
                      aria-label={formatServiceDate(date)}
                      onClick={() => changeDate(date)}
                      className={cn(
                        "flex min-w-[68px] shrink-0 flex-col items-center rounded-[10px] border px-2.5 py-2 transition-colors",
                        active
                          ? "border-brand bg-brand-tint text-brand-deep"
                          : "border-line bg-white text-ink hover:border-line-strong hover:bg-surface",
                      )}
                    >
                      <span
                        className={cn(
                          "text-[10px] font-medium tracking-[0.06em] uppercase",
                          active ? "text-brand" : "text-ink-muted",
                        )}
                      >
                        {isToday ? "Today" : chip.weekday}
                      </span>
                      <span className="mt-0.5 text-[17px] leading-none font-medium">
                        {chip.day}
                      </span>
                      <span className="mt-1 text-[10px] text-ink-muted">{chip.month}</span>
                    </button>
                  )
                })}
              </div>
            </section>

            {tripLoading && (
              <div className="animate-pulse rounded-[14px] border border-line bg-white p-5 motion-reduce:animate-none">
                <div className="h-5 w-48 rounded bg-surface-2" />
                <div className="mt-3 h-3 w-32 rounded bg-surface-2" />
                <div className="mt-6 grid gap-3 sm:grid-cols-3">
                  {[0, 1, 2].map((index) => (
                    <div key={index} className="h-20 rounded-[10px] bg-surface-2" />
                  ))}
                </div>
                <div className="mt-5 h-56 rounded-[10px] bg-surface-2" />
              </div>
            )}

            {!tripLoading && tripError && (
              <div className="rounded-[14px] border border-line bg-white px-5 py-10 text-center">
                <TriangleAlert className="mx-auto size-6 text-destructive" aria-hidden />
                <p className="mt-3 text-[15px] font-medium text-ink">
                  We couldn&apos;t open that date
                </p>
                <p className="mx-auto mt-1 max-w-[420px] text-[13px] text-ink-muted">
                  {tripError}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTripReload((value) => value + 1)}
                    className="inline-flex h-9 items-center gap-2 rounded-[8px] border border-line-strong px-4 text-[13px] font-medium text-ink transition-colors hover:bg-surface"
                  >
                    <RefreshCw className="size-3.5" aria-hidden />
                    Try again
                  </button>
                  <Link
                    href="/search"
                    className="inline-flex h-9 items-center rounded-[8px] bg-brand px-4 text-[13px] font-medium text-white transition-colors hover:bg-brand-dark"
                  >
                    Search trains
                  </Link>
                </div>
              </div>
            )}

            {!tripLoading && trip && (
              <>
                {/* Trip header */}
                <section className="rounded-[14px] border border-line bg-white p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-[20px] leading-tight font-medium tracking-[-0.01em] text-ink sm:text-[22px]">
                          {trip.train.name}
                        </h2>
                        <span className="rounded-full bg-brand-tint px-2 py-0.5 font-mono text-[11px] font-medium text-brand-deep">
                          #{trip.train.code}
                        </span>
                      </div>
                      <p className="mt-1 text-[13px] text-ink-muted">
                        {formatServiceDate(trip.serviceDate)} ·{" "}
                        {formatDurationMinutes(trip.durationMinutes)} journey
                      </p>
                    </div>
                    <span className="rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-muted">
                      Departure 08:00 · provisional
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 rounded-[10px] bg-surface/70 px-3 py-3">
                    <div className="min-w-0">
                      <p className="text-[10px] font-medium tracking-[0.08em] text-ink-muted uppercase">
                        From
                      </p>
                      <p className="mt-0.5 truncate text-[16px] font-medium text-ink">
                        {formatStationName(trip.from.name)}
                      </p>
                      <p className="mt-0.5 text-[12px] text-ink-muted">
                        {formatClock(trip.departureAt)}
                      </p>
                    </div>
                    <div className="flex min-w-[72px] flex-col items-center text-center">
                      <span className="text-[12px] font-medium text-ink-muted">
                        {formatDurationMinutes(trip.durationMinutes)}
                      </span>
                      <div aria-hidden className="mt-1 flex w-full min-w-[56px] items-center gap-1">
                        <span className="size-2 shrink-0 rounded-full border-2 border-brand-mid bg-white" />
                        <span className="h-px flex-1 bg-line-strong" />
                        <span className="size-2 shrink-0 rounded-full bg-brand" />
                      </div>
                    </div>
                    <div className="min-w-0 text-right">
                      <p className="text-[10px] font-medium tracking-[0.08em] text-ink-muted uppercase">
                        To
                      </p>
                      <p className="mt-0.5 truncate text-[16px] font-medium text-ink">
                        {formatStationName(trip.to.name)}
                      </p>
                      <p className="mt-0.5 text-[12px] text-ink-muted">
                        {formatClock(trip.arrivalAt)}
                        {arrivalDayOffset(trip.departureAt, trip.arrivalAt) > 0
                          ? ` +${arrivalDayOffset(trip.departureAt, trip.arrivalAt)}`
                          : ""}
                      </p>
                    </div>
                  </div>

                  {!trip.bookable && (
                    <div className="mt-3 flex items-start gap-2 rounded-[10px] border border-gold/40 bg-[#fdf8ec] px-3 py-2.5 text-[12px] leading-relaxed text-[#7a5a17]">
                      <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                      <p>{closedMessage(trip)}</p>
                    </div>
                  )}
                </section>

                {/* Class chooser */}
                <section aria-label="Choose a class" className="rounded-[14px] border border-line bg-white p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[15px] font-medium text-ink">Choose a class</h2>
                    <span className="text-[11px] text-ink-muted">
                      Fares for the whole journey
                    </span>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    {trip.classes.map((item) => {
                      const active = item.classCode === selectedClass
                      return (
                        <button
                          key={item.classCode}
                          type="button"
                          aria-pressed={active}
                          onClick={() => selectClass(item.classCode)}
                          className={cn(
                            "rounded-[10px] border px-3 py-2.5 text-left transition-colors",
                            active
                              ? "border-brand bg-brand-tint"
                              : "border-line bg-white hover:border-line-strong hover:bg-surface",
                          )}
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                "text-[13px] font-medium",
                                active ? "text-brand-deep" : "text-ink",
                              )}
                            >
                              {item.name}
                            </span>
                            <span
                              className={cn(
                                "text-[12px] font-medium",
                                active ? "text-brand-deep" : "text-ink",
                              )}
                            >
                              {formatBdt(item.farePoisha)}
                            </span>
                          </span>
                          <span className="mt-1 block text-[11px] text-ink-muted">
                            {item.seatsAvailable > 0
                              ? `${item.seatsAvailable} of ${item.totalSeats} left`
                              : "Sold out"}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </section>

                {/* Seat map */}
                <section aria-label="Seat map" className="rounded-[14px] border border-line bg-white p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="text-[15px] font-medium text-ink">
                        Choose your seats
                        {selectedClassInfo ? (
                          <span className="ml-2 text-[12px] font-normal text-ink-muted">
                            {selectedClassInfo.name}
                          </span>
                        ) : null}
                      </h2>
                      <p className="mt-0.5 text-[12px] text-ink-muted">
                        Up to {MAX_SEATS} seats per booking.
                      </p>
                    </div>
                    <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-muted">
                      <li className="flex items-center gap-1.5">
                        <span className="size-3 rounded-[3px] border border-line-strong bg-white" />
                        Available
                      </li>
                      <li className="flex items-center gap-1.5">
                        <span className="size-3 rounded-[3px] bg-brand" />
                        Your seat
                      </li>
                      <li className="flex items-center gap-1.5">
                        <span className="size-3 rounded-[3px] border border-gold/50 bg-[#fdf6e7]" />
                        Held
                      </li>
                      <li className="flex items-center gap-1.5">
                        <span className="size-3 rounded-[3px] border border-line bg-surface-2" />
                        Booked
                      </li>
                    </ul>
                  </div>

                  {seatMapLoading && (
                    <div className="mt-4 flex items-center gap-2 rounded-[10px] border border-line bg-surface/60 px-3 py-6 text-[13px] text-ink-muted">
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                      Loading seats…
                    </div>
                  )}

                  {!seatMapLoading && seatMapError && (
                    <div className="mt-4 rounded-[10px] border border-line bg-surface/60 px-4 py-6 text-center">
                      <p className="text-[13px] text-ink-muted">{seatMapError}</p>
                      <button
                        type="button"
                        onClick={() => setSeatMapReload((value) => value + 1)}
                        className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-line-strong px-3 text-[12px] font-medium text-ink hover:bg-white"
                      >
                        <RefreshCw className="size-3.5" aria-hidden />
                        Try again
                      </button>
                    </div>
                  )}

                  {!seatMapLoading && !seatMapError && seatMap && activeCoachData && (
                    <div className="mt-4">
                      <div
                        role="tablist"
                        aria-label="Coaches"
                        className="flex flex-wrap items-center gap-2"
                      >
                        {seatMap.coaches.map((coach) => {
                          const active = coach.code === activeCoachData.code
                          const free = coach.seats.filter(
                            (seat) => seat.status === "AVAILABLE",
                          ).length
                          return (
                            <button
                              key={coach.code}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              onClick={() => setActiveCoach(coach.code)}
                              className={cn(
                                "inline-flex h-9 items-center gap-2 rounded-[8px] border px-3 text-[12px] font-medium transition-colors",
                                active
                                  ? "border-brand bg-brand-tint text-brand-deep"
                                  : "border-line bg-white text-ink hover:bg-surface",
                              )}
                            >
                              <span>{coach.code}</span>
                              <span className="text-[11px] font-normal text-ink-muted">
                                {free} free
                              </span>
                            </button>
                          )
                        })}
                      </div>

                      <div className="mt-4 rounded-[12px] border border-line bg-surface/40 px-3 py-4 sm:px-5">
                        <div className="mx-auto w-fit rounded-t-[16px] rounded-b-[6px] border border-line bg-white px-8 py-1.5 text-center text-[10px] font-medium tracking-[0.12em] text-ink-muted uppercase">
                          Front of coach {activeCoachData.code}
                        </div>
                        <div className="mx-auto mt-3 w-fit space-y-1.5">
                          {Array.from({ length: activeCoachData.rows }, (_, index) => index + 1).map(
                            (rowNumber) => {
                              const rowSeats = activeCoachData.seats.filter(
                                (seat) => seat.row === rowNumber,
                              )
                              const renderSeat = (column: number) => {
                                const seat = rowSeats.find((item) => item.column === column)
                                if (!seat) return <span key={column} className="size-8 sm:size-9" />
                                return (
                                  <SeatButton
                                    key={seat.seatId}
                                    seat={seat}
                                    coachCode={activeCoachData.code}
                                    selected={selectedSeats.some(
                                      (item) => item.seatId === seat.seatId,
                                    )}
                                    onToggle={toggleSeat}
                                  />
                                )
                              }

                              return (
                                <div
                                  key={rowNumber}
                                  className="flex items-center justify-center gap-2"
                                >
                                  <span className="w-4 text-right text-[10px] text-ink-subtle">
                                    {rowNumber}
                                  </span>
                                  <div className="grid grid-cols-2 gap-1.5">
                                    {renderSeat(1)}
                                    {renderSeat(2)}
                                  </div>
                                  <span aria-hidden className="w-3 sm:w-4" />
                                  <div className="grid grid-cols-2 gap-1.5">
                                    {renderSeat(3)}
                                    {renderSeat(4)}
                                  </div>
                                </div>
                              )
                            },
                          )}
                        </div>
                        <p className="mt-4 text-center text-[11px] text-ink-subtle">
                          Seat labels include the coach code, e.g. {activeCoachData.code}-1A.
                        </p>
                      </div>

                      {notice && (
                        <p
                          role="status"
                          className="mt-3 rounded-[8px] bg-[#fdf6e7] px-3 py-2 text-[12px] text-[#7a5a17]"
                        >
                          {notice}
                        </p>
                      )}
                    </div>
                  )}

                  {!seatMapLoading && !seatMapError && seatMap && !activeCoachData && (
                    <p className="mt-4 text-[13px] text-ink-muted">
                      No coaches are configured for this class.
                    </p>
                  )}
                </section>
              </>
            )}
          </div>

          {/* Desktop summary */}
          <aside className="hidden lg:sticky lg:top-[94px] lg:block">
            <BookingSummaryPanel
              trip={trip}
              selectedClassInfo={selectedClassInfo}
              selectedSeats={selectedSeats}
              totalPoisha={totalPoisha}
              disabled={continueDisabled}
              label={continueLabel}
              onContinue={continueToPassengers}
            />
          </aside>
        </div>
      </div>

      {/* Mobile sticky CTA */}
      {trip && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 px-4 py-3 shadow-[0_-8px_24px_rgba(17,24,39,0.08)] backdrop-blur-md lg:hidden">
          <div className="mx-auto flex max-w-[720px] items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-medium text-ink">
                {selectedSeats.length === 0
                  ? "No seats selected"
                  : `${selectedSeats.length} ${selectedSeats.length === 1 ? "seat" : "seats"} · ${formatBdt(totalPoisha)}`}
              </p>
              <p className="truncate text-[11px] text-ink-muted">
                {trip.train.name} · {formatServiceDate(trip.serviceDate, { year: false })}
              </p>
            </div>
            <button
              type="button"
              disabled={continueDisabled}
              onClick={continueToPassengers}
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-[10px] bg-brand px-4 text-[14px] font-medium text-white transition-colors hover:bg-brand-dark disabled:cursor-not-allowed disabled:bg-line-strong disabled:text-ink-muted"
            >
              {sessionStatus === "loading" ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <ArrowRight className="size-4" aria-hidden />
              )}
              Continue
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function BookingSummaryPanel({
  trip,
  selectedClassInfo,
  selectedSeats,
  totalPoisha,
  disabled,
  label,
  onContinue,
}: Readonly<{
  trip: Trip | null
  selectedClassInfo: Trip["classes"][number] | undefined
  selectedSeats: DraftSeat[]
  totalPoisha: number
  disabled: boolean
  label: string
  onContinue: () => void
}>) {
  return (
    <div className="rounded-[14px] border border-line bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <h2 className="text-[14px] font-medium text-ink">Your booking</h2>
        <span className="rounded-full bg-brand-tint px-2 py-0.5 text-[11px] font-medium text-brand-deep">
          {selectedSeats.length} of {MAX_SEATS}
        </span>
      </div>

      <div className="space-y-3 px-4 py-4">
        {trip ? (
          <>
            <div>
              <p className="text-[13px] font-medium text-ink">{trip.train.name}</p>
              <p className="mt-0.5 font-mono text-[11px] text-ink-muted">#{trip.train.code}</p>
            </div>
            <dl className="space-y-2 text-[12px]">
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Date</dt>
                <dd className="text-right font-medium text-ink">
                  {formatServiceDate(trip.serviceDate)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Departs</dt>
                <dd className="text-right font-medium text-ink">
                  {formatClock(trip.departureAt)} · provisional
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Route</dt>
                <dd className="text-right font-medium text-ink">
                  {formatStationName(trip.from.name)} →{" "}
                  {formatStationName(trip.to.name)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Class</dt>
                <dd className="text-right font-medium text-ink">
                  {selectedClassInfo?.name ?? "—"} ·{" "}
                  {formatBdt(selectedClassInfo?.farePoisha ?? 0)} each
                </dd>
              </div>
            </dl>

            {selectedSeats.length > 0 && (
              <div className="border-t border-line pt-3">
                <p className="text-[11px] font-medium tracking-[0.06em] text-ink-muted uppercase">
                  Seats
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {selectedSeats.map((seat) => (
                    <span
                      key={seat.seatId}
                      className="rounded-[6px] bg-brand-tint px-2 py-1 font-mono text-[11px] font-medium text-brand-deep"
                    >
                      {seat.label}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
              <span className="text-[13px] font-medium text-ink">Total</span>
              <span className="text-[18px] font-medium tracking-[-0.01em] text-ink">
                {formatBdt(totalPoisha)}
              </span>
            </div>
          </>
        ) : (
          <p className="text-[13px] text-ink-muted">
            Pick a date to see the trip summary.
          </p>
        )}

        <button
          type="button"
          disabled={disabled}
          onClick={onContinue}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-brand px-4 text-[14px] font-medium text-white transition-colors hover:bg-brand-dark disabled:cursor-not-allowed disabled:bg-line-strong disabled:text-ink-muted"
        >
          {label}
          {!disabled && <ArrowRight className="size-4" aria-hidden />}
        </button>

        {trip && !trip.bookable && (
          <p className="text-[11px] leading-relaxed text-ink-muted">{closedMessage(trip)}</p>
        )}
        {trip && trip.bookable && (
          <p className="text-[11px] leading-relaxed text-ink-muted">
            Seats are held only after you create the booking on the review step. Payment
            isn&apos;t connected yet in this build.
          </p>
        )}
      </div>
    </div>
  )
}
