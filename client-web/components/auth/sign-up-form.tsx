"use client"

import { useState } from "react"
import Link from "next/link"
import { AlertCircle, ArrowRight, Check, Loader2 } from "lucide-react"

import { PasswordField, TextField } from "@/components/auth/field"
import { useSession } from "@/components/auth/session-provider"
import { authClient } from "@/lib/auth-client"

/**
 * Sign-up form.
 *
 * The role is never collected here and never sent: Better Auth's admin plugin assigns
 * `passenger` on the server for every public sign-up (AGENTS.md invariant 8). Staff
 * accounts are promoted by an admin later.
 */

const MIN_PASSWORD_LENGTH = 10
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

const FIELD_ORDER = ["name", "email", "password", "confirmPassword", "terms"] as const
type FieldName = (typeof FIELD_ORDER)[number]

type FieldErrors = Partial<Record<FieldName, string>>

interface FormValues {
  name: string
  email: string
  password: string
  confirmPassword: string
  terms: boolean
}

const EMPTY_FORM: FormValues = {
  name: "",
  email: "",
  password: "",
  confirmPassword: "",
  terms: false,
}

function validate(values: FormValues): FieldErrors {
  const errors: FieldErrors = {}
  const name = values.name.trim()

  if (name.length < 2) errors.name = "Enter your full name."
  else if (name.length > 80) errors.name = "Use 80 characters or fewer."

  if (!EMAIL_PATTERN.test(values.email.trim())) errors.email = "Enter a valid email address."

  if (values.password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = "The passwords don't match."
  }

  if (!values.terms) errors.terms = "Accept the terms to create an account."

  return errors
}

interface SignUpFailure {
  code?: string
  message?: string
  status?: number
}

function explainSignUpFailure(failure: SignUpFailure): { field?: FieldName; message: string } {
  switch (failure.code) {
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return {
        field: "email",
        message: "An account already exists with this email. Sign in instead.",
      }
    case "INVALID_EMAIL":
      return { field: "email", message: "Enter a valid email address." }
    case "PASSWORD_TOO_SHORT":
      return { field: "password", message: `Use at least ${MIN_PASSWORD_LENGTH} characters.` }
    case "PASSWORD_TOO_LONG":
      return { field: "password", message: "That password is too long." }
    case "PASSWORD_COMPROMISED":
      return {
        field: "password",
        message: "That password appears in a public data breach. Choose a different one.",
      }
  }

  if (failure.status === 429) {
    return { message: "Too many attempts. Wait a minute, then try again." }
  }

  return { message: "We couldn't create your account. Check your details and try again." }
}

const PROMISES = [
  "Live seat maps for every class",
  "bKash, Nagad, Rocket or card",
  "Instant PNR and QR ticket on payment",
]

export function SignUpForm() {
  const { refresh } = useSession()
  const [values, setValues] = useState<FormValues>(EMPTY_FORM)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [createdName, setCreatedName] = useState<string | null>(null)

  const update = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    setFormError(null)
    const nextErrors = validate(values)
    setErrors(nextErrors)

    const firstError = FIELD_ORDER.find((field) => nextErrors[field])
    if (firstError) {
      document.getElementById(firstError)?.focus()
      return
    }

    setPending(true)
    try {
      const { error } = await authClient.signUp.email({
        name: values.name.trim(),
        email: values.email.trim().toLowerCase(),
        password: values.password,
      })

      if (error) {
        const failure = explainSignUpFailure(error)
        if (failure.field) {
          setErrors({ [failure.field]: failure.message })
          document.getElementById(failure.field)?.focus()
        } else {
          setFormError(failure.message)
        }
        return
      }

      setCreatedName(values.name.trim().split(/\s+/)[0] ?? "there")
      setValues(EMPTY_FORM)
      // Sign-up signs the user in, so the header and dashboard pick the session up
      // without a manual reload.
      await refresh()
    } catch {
      setFormError("We couldn't reach the server. Check your connection and try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex w-full max-w-[1040px] flex-col overflow-hidden rounded-[16px] border border-line bg-white shadow-[0_24px_60px_-30px_rgba(17,24,39,0.25)] lg:grid lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
      <aside className="relative isolate order-2 overflow-hidden bg-brand-deep px-6 py-8 text-white sm:px-8 lg:order-1 lg:flex lg:flex-col lg:justify-center lg:px-10 lg:py-12">
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-[radial-gradient(120%_90%_at_100%_0%,rgba(255,255,255,0.16),transparent_60%)]"
        />
        <div
          aria-hidden
          className="absolute -right-20 -bottom-24 -z-10 size-64 rounded-full border border-white/10"
        />
        <div
          aria-hidden
          className="absolute -right-10 -bottom-10 -z-10 size-64 rounded-full border border-white/10"
        />

        <p className="text-[12px] font-medium tracking-[0.14em] text-white/60 uppercase">
          Passenger account
        </p>
        <h2 className="mt-3 max-w-[280px] text-[28px] leading-[1.2] font-medium tracking-[-0.02em] text-balance lg:text-[32px]">
          One seat, one passenger. Always.
        </h2>
        <p className="mt-3 max-w-[300px] text-[15px] leading-relaxed text-white/75">
          Your account keeps every PNR, seat and payment in one place — and makes the next booking a
          two-tap job.
        </p>

        <ul className="mt-6 space-y-2.5">
          {PROMISES.map((promise) => (
            <li key={promise} className="flex items-start gap-2.5">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-white/15">
                <Check className="size-3.5 text-white" strokeWidth={2.6} />
              </span>
              <span className="text-[14px] leading-snug text-white/90">{promise}</span>
            </li>
          ))}
        </ul>

        <p className="mt-8 max-w-[300px] border-t border-white/15 pt-4 text-[12px] leading-relaxed text-white/60">
          Counter and administrator accounts are issued by RailBondhu staff. Roles are never chosen at
          sign-up.
        </p>
      </aside>

      <div className="order-1 px-5 py-8 sm:px-8 lg:order-2 lg:px-10 lg:py-12">
        {createdName ? (
          <div className="lg:py-6">
            <span className="grid size-11 place-items-center rounded-full bg-brand-tint">
              <Check className="size-5 text-brand" strokeWidth={2.6} />
            </span>
            <h1 className="mt-5 text-[26px] leading-tight font-medium tracking-[-0.02em] text-ink lg:text-[30px]">
              You&apos;re in, {createdName}.
            </h1>
            <p className="mt-3 max-w-[380px] text-[15px] leading-relaxed text-ink-muted">
              Your passenger account is ready and you&apos;re signed in on this device. Your dashboard
              shows the account the API has on file.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <Link
                href="/dashboard"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-[10px] bg-brand px-5 text-[16px] font-medium text-white transition-colors hover:bg-brand-dark"
              >
                Go to dashboard
                <ArrowRight className="size-4" />
              </Link>
              <Link
                href="/"
                className="text-[15px] font-medium text-ink-muted transition-colors hover:text-ink"
              >
                Back to home
              </Link>
            </div>
          </div>
        ) : (
          <>
            <h1 className="text-[26px] leading-tight font-medium tracking-[-0.02em] text-ink lg:text-[30px]">
              Create your account
            </h1>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">
              Takes about a minute. Everyone starts with a passenger account.
            </p>

            {formError && (
              <div
                role="alert"
                className="mt-6 flex items-start gap-2.5 rounded-[10px] border border-destructive/25 bg-destructive/5 px-3.5 py-3"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
                <p className="text-[14px] leading-snug text-destructive">{formError}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
              <TextField
                id="name"
                label="Full name"
                value={values.name}
                onChange={(value) => update("name", value)}
                autoComplete="name"
                placeholder="A. Rahman"
                maxLength={80}
                error={errors.name}
              />

              <TextField
                id="email"
                label="Email"
                type="email"
                inputMode="email"
                value={values.email}
                onChange={(value) => update("email", value)}
                autoComplete="email"
                placeholder="you@example.com"
                error={errors.email}
              />

              <PasswordField
                id="password"
                label="Password"
                value={values.password}
                onChange={(value) => update("password", value)}
                autoComplete="new-password"
                hint={`At least ${MIN_PASSWORD_LENGTH} characters. We also block passwords found in public breaches.`}
                error={errors.password}
              />

              <PasswordField
                id="confirmPassword"
                label="Confirm password"
                value={values.confirmPassword}
                onChange={(value) => update("confirmPassword", value)}
                autoComplete="new-password"
                error={errors.confirmPassword}
              />

              <div>
                <label htmlFor="terms" className="flex items-start gap-2.5 text-[14px] text-ink-muted">
                  <input
                    id="terms"
                    name="terms"
                    type="checkbox"
                    checked={values.terms}
                    onChange={(event) => update("terms", event.target.checked)}
                    aria-invalid={errors.terms ? true : undefined}
                    aria-describedby={errors.terms ? "terms-error" : undefined}
                    className="mt-0.5 size-4 shrink-0 rounded-[4px] border-line-strong accent-brand"
                  />
                  <span className="leading-snug">
                    I agree to the{" "}
                    <Link href="/terms" className="font-medium text-ink underline underline-offset-2">
                      terms of service
                    </Link>{" "}
                    and{" "}
                    <Link href="/privacy" className="font-medium text-ink underline underline-offset-2">
                      privacy policy
                    </Link>
                    .
                  </span>
                </label>
                {errors.terms && (
                  <p id="terms-error" className="mt-1.5 text-[13px] font-medium text-destructive">
                    {errors.terms}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={pending}
                aria-busy={pending}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-brand text-[16px] font-medium text-white transition-colors hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-70"
              >
                {pending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Creating your account…
                  </>
                ) : (
                  "Create account"
                )}
              </button>
            </form>

            <p className="mt-6 text-[14px] text-ink-muted">
              Already have an account?{" "}
              <Link href="/sign-in" className="font-medium text-brand underline-offset-2 hover:underline">
                Log in
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  )
}
