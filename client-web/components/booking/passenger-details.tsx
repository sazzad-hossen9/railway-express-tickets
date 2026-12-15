"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState, type FormEvent } from "react"
import { ArrowLeft, ArrowRight, Armchair, Mail, Phone, Ticket, Users } from "lucide-react"

import { inputClass } from "@/components/auth/field"
import { BookingStepper } from "@/components/booking/booking-stepper"
import { BookingDraftSummary } from "@/components/booking/booking-summary"
import {
  loadBookingDraft,
  saveBookingDraft,
  type BookingDraft,
  type DraftPassenger,
} from "@/lib/booking-draft"
import type { Gender } from "@/lib/bookings"
import { formatServiceDate, formatStationName } from "@/lib/trips"
import { cn } from "@/lib/utils"

const NAME_PATTERN = /^[\p{L} .'-]+$/u
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PHONE_PATTERN = /^(?:\+8801[3-9]\d{8}|01[3-9]\d{8})$/

const GENDERS: { value: Gender; label: string }[] = [
  { value: "MALE", label: "Male" },
  { value: "FEMALE", label: "Female" },
  { value: "OTHER", label: "Other" },
]

interface PassengerForm {
  seatId: string
  name: string
  age: string
  gender: Gender | ""
}

interface PassengerFieldErrors {
  name?: string
  age?: string
  gender?: string
}

interface FormErrors {
  passengers: Record<string, PassengerFieldErrors>
  email?: string
  phone?: string
}

const NO_ERRORS: FormErrors = { passengers: {} }

function validateName(value: string): string | undefined {
  const trimmed = value.trim()
  if (trimmed.length === 0) return "Enter the passenger's full name."
  if (trimmed.length < 2) return "Name must be at least 2 characters."
  if (trimmed.length > 80) return "Name must be at most 80 characters."
  if (!NAME_PATTERN.test(trimmed)) {
    return "Use letters, spaces, dots, apostrophes and dashes only."
  }
  return undefined
}

function validateAge(value: string): { age?: number; error?: string } {
  const trimmed = value.trim()
  if (!/^\d{1,3}$/.test(trimmed)) return { error: "Enter age as a whole number." }

  const age = Number(trimmed)
  if (age < 1 || age > 120) return { error: "Age must be between 1 and 120." }
  return { age }
}

function validateEmail(value: string): string | undefined {
  const trimmed = value.trim()
  if (trimmed.length === 0) return "Enter a contact email."
  if (trimmed.length > 254 || !EMAIL_PATTERN.test(trimmed)) {
    return "Enter a valid email address."
  }
  return undefined
}

function validatePhone(value: string): string | undefined {
  const normalized = value.trim().replace(/[\s()-]/g, "")
  if (normalized.length === 0) return "Enter a contact mobile number."
  if (!PHONE_PATTERN.test(normalized)) {
    return "Enter a Bangladeshi mobile number, e.g. 01712345678."
  }
  return undefined
}

function seatLabelOf(draft: BookingDraft, seatId: string): string {
  const seat = draft.seats.find((item) => item.seatId === seatId)
  return seat ? seat.label : seatId
}

/**
 * Passenger details step. Seats are not held while this form is open, so nothing is
 * reserved until the review step calls `POST /bookings`. Input rules mirror the API
 * schema; the server re-validates everything and owns the final fare.
 */
export function PassengerDetails() {
  const router = useRouter()
  const [draft, setDraft] = useState<BookingDraft | null>(null)
  const [draftState, setDraftState] = useState<"loading" | "ready" | "missing">("loading")
  const [passengers, setPassengers] = useState<PassengerForm[]>([])
  const [email, setEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [errors, setErrors] = useState<FormErrors>(NO_ERRORS)

  // The draft lives in sessionStorage, so it is read after mount; reading during the
  // first render would make the server and client markup disagree.
  useEffect(() => {
    function load() {
      const stored = loadBookingDraft()
      if (!stored) {
        setDraftState("missing")
        return
      }

      setDraft(stored)
      setPassengers(
        stored.seats.map((seat) => {
          const saved = stored.passengers.find((item) => item.seatId === seat.seatId)
          return {
            seatId: seat.seatId,
            name: saved?.name ?? "",
            age: saved?.age === null || saved?.age === undefined ? "" : String(saved.age),
            gender: saved?.gender ?? "",
          }
        }),
      )
      setEmail(stored.contact.email)
      setPhone(stored.contact.phone)
      setDraftState("ready")
    }

    load()
  }, [])

  const updatePassenger = (seatId: string, patch: Partial<PassengerForm>) => {
    setPassengers((current) =>
      current.map((item) => (item.seatId === seatId ? { ...item, ...patch } : item)),
    )
    setErrors((current) => {
      const existing = current.passengers[seatId]
      if (!existing) return current
      const next: PassengerFieldErrors = { ...existing }
      for (const key of Object.keys(patch) as (keyof PassengerFieldErrors)[]) {
        delete next[key]
      }
      return { ...current, passengers: { ...current.passengers, [seatId]: next } }
    })
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft) return

    const nextErrors: FormErrors = { passengers: {} }
    const resolved: DraftPassenger[] = []
    let invalid = false

    for (const passenger of passengers) {
      const fieldErrors: PassengerFieldErrors = {}
      const nameError = validateName(passenger.name)
      if (nameError) fieldErrors.name = nameError

      const ageResult = validateAge(passenger.age)
      if (ageResult.error) fieldErrors.age = ageResult.error

      if (!passenger.gender) fieldErrors.gender = "Choose a gender."

      if (Object.keys(fieldErrors).length > 0) {
        nextErrors.passengers[passenger.seatId] = fieldErrors
        invalid = true
      }

      resolved.push({
        seatId: passenger.seatId,
        name: passenger.name.trim(),
        age: ageResult.age ?? null,
        gender: passenger.gender || null,
      })
    }

    const emailError = validateEmail(email)
    if (emailError) {
      nextErrors.email = emailError
      invalid = true
    }

    const phoneError = validatePhone(phone)
    if (phoneError) {
      nextErrors.phone = phoneError
      invalid = true
    }

    setErrors(nextErrors)
    if (invalid) return

    saveBookingDraft({
      ...draft,
      passengers: resolved,
      contact: { email: email.trim().toLowerCase(), phone: phone.trim() },
      updatedAt: new Date().toISOString(),
    })

    router.push("/bookings/new/review")
  }

  if (draftState === "loading") {
    return (
      <div className="min-h-[70vh] bg-surface/60 pb-16">
        <BookingStepper current={2} />
        <div className="mx-auto w-full max-w-[1240px] px-4 pt-6 sm:px-6 lg:pt-8">
          <div className="h-8 w-56 animate-pulse rounded bg-surface-2 motion-reduce:animate-none" />
          <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_336px]">
            <div className="h-64 animate-pulse rounded-[14px] border border-line bg-white motion-reduce:animate-none" />
            <div className="hidden h-56 animate-pulse rounded-[14px] border border-line bg-white motion-reduce:animate-none lg:block" />
          </div>
        </div>
      </div>
    )
  }

  if (draftState === "missing" || !draft) {
    return (
      <div className="min-h-[70vh] bg-surface/60 pb-16">
        <BookingStepper current={2} />
        <div className="mx-auto w-full max-w-[720px] px-4 py-14 sm:px-6 lg:py-20">
          <div className="rounded-[14px] border border-line bg-white px-6 py-10 text-center">
            <Armchair className="mx-auto size-6 text-brand" aria-hidden />
            <h1 className="mt-3 text-[20px] font-medium text-ink">
              Your seat selection expired
            </h1>
            <p className="mx-auto mt-2 max-w-[420px] text-[14px] leading-relaxed text-ink-muted">
              Passenger details are filled in right after choosing seats. Pick a train,
              class and seat to start a new booking.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Link
                href="/search"
                className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-brand px-4 text-[14px] font-medium text-white transition-colors hover:bg-brand-dark"
              >
                <Ticket className="size-4" aria-hidden />
                Search trains
              </Link>
              <Link
                href="/bookings"
                className="inline-flex h-10 items-center rounded-[10px] border border-line-strong px-4 text-[14px] font-medium text-ink transition-colors hover:bg-surface"
              >
                My bookings
              </Link>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const seatCount = draft.seats.length

  return (
    <div className="min-h-[70vh] bg-surface/60 pb-16">
      <BookingStepper current={2} />

      <div className="mx-auto w-full max-w-[1240px] px-4 pt-5 sm:px-6 lg:pt-8">
        <Link
          href={`/trains/${draft.trainId}?date=${encodeURIComponent(draft.serviceDate)}`}
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-brand transition-colors hover:text-brand-dark"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          Change seats
        </Link>

        <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_336px] lg:items-start">
          <div className="min-w-0 space-y-5">
            <header>
              <h1 className="text-[24px] leading-tight font-medium tracking-[-0.01em] text-ink sm:text-[28px]">
                Passenger details
              </h1>
              <p className="mt-1.5 text-[13px] leading-relaxed text-ink-muted sm:text-[14px]">
                {formatStationName(draft.fromName)} → {formatStationName(draft.toName)} ·{" "}
                {formatServiceDate(draft.serviceDate, { year: false })} · {seatCount}{" "}
                {seatCount === 1 ? "seat" : "seats"}
              </p>
            </header>

            <form onSubmit={onSubmit} noValidate className="space-y-4">
              <section
                aria-labelledby="passengers-heading"
                className="rounded-[14px] border border-line bg-white p-4 sm:p-5"
              >
                <div className="flex items-center gap-2">
                  <Users className="size-4 text-brand" aria-hidden />
                  <h2 id="passengers-heading" className="text-[15px] font-medium text-ink">
                    Who is travelling?
                  </h2>
                </div>
                <p className="mt-1 text-[12px] leading-relaxed text-ink-muted">
                  Names should match the passenger&apos;s photo ID. Only the lead contact
                  receives booking updates.
                </p>

                <div className="mt-4 space-y-4">
                  {passengers.map((passenger, index) => {
                    const fieldErrors = errors.passengers[passenger.seatId] ?? {}
                    const seatLabel = seatLabelOf(draft, passenger.seatId)
                    const nameId = `passenger-${passenger.seatId}-name`
                    const ageId = `passenger-${passenger.seatId}-age`
                    const genderId = `passenger-${passenger.seatId}-gender`

                    return (
                      <fieldset
                        key={passenger.seatId}
                        className="rounded-[10px] border border-line bg-surface/40 p-3.5 sm:p-4"
                      >
                        <legend className="flex items-center gap-2 px-1">
                          <span className="text-[13px] font-medium text-ink">
                            Passenger {index + 1}
                          </span>
                          <span className="rounded-[6px] bg-white px-1.5 py-0.5 font-mono text-[11px] font-medium text-brand-deep">
                            {seatLabel}
                          </span>
                        </legend>

                        <div className="mt-2 grid gap-3 sm:grid-cols-2">
                          <div className="sm:col-span-2">
                            <label htmlFor={nameId} className="block text-[13px] font-medium text-ink">
                              Full name
                            </label>
                            <input
                              id={nameId}
                              name={nameId}
                              type="text"
                              value={passenger.name}
                              onChange={(event) =>
                                updatePassenger(passenger.seatId, { name: event.target.value })
                              }
                              autoComplete="off"
                              maxLength={80}
                              aria-invalid={fieldErrors.name ? true : undefined}
                              aria-describedby={fieldErrors.name ? `${nameId}-error` : undefined}
                              className={cn(inputClass, "mt-1.5")}
                            />
                            {fieldErrors.name && (
                              <p
                                id={`${nameId}-error`}
                                className="mt-1 text-[12px] font-medium text-destructive"
                              >
                                {fieldErrors.name}
                              </p>
                            )}
                          </div>

                          <div>
                            <label htmlFor={ageId} className="block text-[13px] font-medium text-ink">
                              Age
                            </label>
                            <input
                              id={ageId}
                              name={ageId}
                              type="text"
                              inputMode="numeric"
                              value={passenger.age}
                              onChange={(event) =>
                                updatePassenger(passenger.seatId, {
                                  age: event.target.value.replace(/\D/g, "").slice(0, 3),
                                })
                              }
                              autoComplete="off"
                              placeholder="e.g. 32"
                              aria-invalid={fieldErrors.age ? true : undefined}
                              aria-describedby={fieldErrors.age ? `${ageId}-error` : undefined}
                              className={cn(inputClass, "mt-1.5")}
                            />
                            {fieldErrors.age && (
                              <p
                                id={`${ageId}-error`}
                                className="mt-1 text-[12px] font-medium text-destructive"
                              >
                                {fieldErrors.age}
                              </p>
                            )}
                          </div>

                          <div>
                            <label
                              htmlFor={genderId}
                              className="block text-[13px] font-medium text-ink"
                            >
                              Gender
                            </label>
                            <select
                              id={genderId}
                              name={genderId}
                              value={passenger.gender}
                              onChange={(event) =>
                                updatePassenger(passenger.seatId, {
                                  gender: event.target.value as Gender | "",
                                })
                              }
                              aria-invalid={fieldErrors.gender ? true : undefined}
                              aria-describedby={
                                fieldErrors.gender ? `${genderId}-error` : undefined
                              }
                              className={cn(inputClass, "mt-1.5 appearance-none pr-9")}
                            >
                              <option value="">Select</option>
                              {GENDERS.map((option) => (
                                <option key={option.value} value={option.value}>
                                  {option.label}
                                </option>
                              ))}
                            </select>
                            {fieldErrors.gender && (
                              <p
                                id={`${genderId}-error`}
                                className="mt-1 text-[12px] font-medium text-destructive"
                              >
                                {fieldErrors.gender}
                              </p>
                            )}
                          </div>
                        </div>
                      </fieldset>
                    )
                  })}
                </div>
              </section>

              <section
                aria-labelledby="contact-heading"
                className="rounded-[14px] border border-line bg-white p-4 sm:p-5"
              >
                <div className="flex items-center gap-2">
                  <Mail className="size-4 text-brand" aria-hidden />
                  <h2 id="contact-heading" className="text-[15px] font-medium text-ink">
                    Contact details
                  </h2>
                </div>
                <p className="mt-1 text-[12px] leading-relaxed text-ink-muted">
                  We use these only for this booking&apos;s confirmation and journey
                  updates.
                </p>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="contact-email" className="block text-[13px] font-medium text-ink">
                      Email
                    </label>
                    <input
                      id="contact-email"
                      name="contact-email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value)
                        setErrors((current) => ({ ...current, email: undefined }))
                      }}
                      maxLength={254}
                      aria-invalid={errors.email ? true : undefined}
                      aria-describedby={errors.email ? "contact-email-error" : undefined}
                      className={cn(inputClass, "mt-1.5")}
                    />
                    {errors.email && (
                      <p
                        id="contact-email-error"
                        className="mt-1 text-[12px] font-medium text-destructive"
                      >
                        {errors.email}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="contact-phone" className="block text-[13px] font-medium text-ink">
                      Mobile number
                    </label>
                    <div className="relative mt-1.5">
                      <Phone
                        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-subtle"
                        aria-hidden
                      />
                      <input
                        id="contact-phone"
                        name="contact-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        value={phone}
                        onChange={(event) => {
                          setPhone(event.target.value)
                          setErrors((current) => ({ ...current, phone: undefined }))
                        }}
                        placeholder="01712345678"
                        maxLength={20}
                        aria-invalid={errors.phone ? true : undefined}
                        aria-describedby={
                          errors.phone ? "contact-phone-error" : "contact-phone-hint"
                        }
                        className={cn(inputClass, "pl-9")}
                      />
                    </div>
                    {errors.phone ? (
                      <p
                        id="contact-phone-error"
                        className="mt-1 text-[12px] font-medium text-destructive"
                      >
                        {errors.phone}
                      </p>
                    ) : (
                      <p id="contact-phone-hint" className="mt-1 text-[12px] text-ink-muted">
                        Bangladeshi mobile, with or without +880.
                      </p>
                    )}
                  </div>
                </div>
              </section>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                <Link
                  href={`/trains/${draft.trainId}?date=${encodeURIComponent(draft.serviceDate)}`}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-[10px] border border-line-strong px-4 text-[14px] font-medium text-ink transition-colors hover:bg-white"
                >
                  <ArrowLeft className="size-4" aria-hidden />
                  Back to seats
                </Link>
                <button
                  type="submit"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-[10px] bg-brand px-5 text-[14px] font-medium text-white transition-colors hover:bg-brand-dark"
                >
                  Review booking
                  <ArrowRight className="size-4" aria-hidden />
                </button>
              </div>
            </form>
          </div>

          <aside className="hidden lg:sticky lg:top-[94px] lg:block">
            <BookingDraftSummary draft={draft} />
          </aside>
        </div>
      </div>
    </div>
  )
}
