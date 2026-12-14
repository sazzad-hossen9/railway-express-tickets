"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AlertCircle, Check, Loader2 } from "lucide-react"

import { PasswordField, TextField } from "@/components/auth/field"
import { useSession } from "@/components/auth/session-provider"
import { authClient } from "@/lib/auth-client"

/**
 * Sign-in form.
 *
 * Failures never say whether an email exists: every credential problem collapses to
 * one message (SECURITY.md — no account enumeration on sign-in).
 */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

interface FormValues {
  email: string
  password: string
  remember: boolean
}

interface SignInFailure {
  code?: string
  status?: number
}

function explainSignInFailure(failure: SignInFailure): string {
  switch (failure.code) {
    case "EMAIL_NOT_VERIFIED":
      return "Verify your email address before signing in."
    case "BANNED_USER":
      return "This account has been suspended. Contact support if you think that's a mistake."
    case "INVALID_EMAIL_OR_PASSWORD":
      return "Email or password is incorrect."
  }

  if (failure.status === 429) {
    return "Too many sign-in attempts. Wait a minute, then try again."
  }

  return "We couldn't sign you in. Check your details and try again."
}

const PROMISES = ["Bookings and PNR tickets in one place", "One account for every journey"]

export function SignInForm({ nextPath }: { nextPath: string }) {
  const router = useRouter()
  const { refresh } = useSession()

  const [values, setValues] = useState<FormValues>({ email: "", password: "", remember: true })
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    setFormError(null)
    const nextErrors: { email?: string; password?: string } = {}
    if (!EMAIL_PATTERN.test(values.email.trim())) nextErrors.email = "Enter a valid email address."
    if (values.password.length === 0) nextErrors.password = "Enter your password."
    setErrors(nextErrors)

    const firstError = nextErrors.email ? "email" : nextErrors.password ? "password" : null
    if (firstError) {
      document.getElementById(firstError)?.focus()
      return
    }

    setPending(true)
    try {
      const { error } = await authClient.signIn.email({
        email: values.email.trim().toLowerCase(),
        password: values.password,
        rememberMe: values.remember,
      })

      if (error) {
        setFormError(explainSignInFailure(error))
        document.getElementById("password")?.focus()
        return
      }

      // The cookie now exists on the API origin; reload the profile so the header and
      // any guarded page see the authenticated state before we navigate.
      await refresh()
      router.replace(nextPath)
      router.refresh()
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
          Welcome back
        </p>
        <h2 className="mt-3 max-w-[280px] text-[28px] leading-[1.2] font-medium tracking-[-0.02em] text-balance lg:text-[32px]">
          Your seat map is right where you left it.
        </h2>
        <p className="mt-3 max-w-[300px] text-[15px] leading-relaxed text-white/75">
          Log in to pick up a booking, finish a payment or download a ticket.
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
          Trouble signing in?{" "}
          <a href="mailto:support@railbondhu.com" className="underline underline-offset-2 hover:text-white">
            support@railbondhu.com
          </a>
        </p>
      </aside>

      <div className="order-1 px-5 py-8 sm:px-8 lg:order-2 lg:px-10 lg:py-12">
        <h1 className="text-[26px] leading-tight font-medium tracking-[-0.02em] text-ink lg:text-[30px]">
          Log in
        </h1>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">
          Use the email and password you signed up with.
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
            id="email"
            label="Email"
            type="email"
            inputMode="email"
            value={values.email}
            onChange={(value) => {
              setValues((current) => ({ ...current, email: value }))
              setErrors((current) => ({ ...current, email: undefined }))
            }}
            autoComplete="email"
            placeholder="you@example.com"
            error={errors.email}
          />

          <PasswordField
            id="password"
            label="Password"
            value={values.password}
            onChange={(value) => {
              setValues((current) => ({ ...current, password: value }))
              setErrors((current) => ({ ...current, password: undefined }))
            }}
            autoComplete="current-password"
            error={errors.password}
          />

          <label htmlFor="remember" className="flex items-center gap-2.5 text-[14px] text-ink-muted">
            <input
              id="remember"
              name="remember"
              type="checkbox"
              checked={values.remember}
              onChange={(event) =>
                setValues((current) => ({ ...current, remember: event.target.checked }))
              }
              className="size-4 shrink-0 rounded-[4px] border-line-strong accent-brand"
            />
            Keep me signed in on this device
          </label>

          <button
            type="submit"
            disabled={pending}
            aria-busy={pending}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-brand text-[16px] font-medium text-white transition-colors hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-70"
          >
            {pending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Signing in…
              </>
            ) : (
              "Log in"
            )}
          </button>
        </form>

        <p className="mt-6 text-[14px] text-ink-muted">
          New to RailBondhu?{" "}
          <Link href="/sign-up" className="font-medium text-brand underline-offset-2 hover:underline">
            Create an account
          </Link>
        </p>

        <p className="mt-4 text-[13px] text-ink-muted">
          After signing in you&apos;ll go straight to your dashboard.
        </p>
      </div>
    </div>
  )
}
