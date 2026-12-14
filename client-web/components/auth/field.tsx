"use client"

import { useState } from "react"
import { Eye, EyeOff } from "lucide-react"

import { cn } from "@/lib/utils"

/** Shared input chrome: 48px tall, 10px radius, brand focus ring, red when invalid. */
export const inputClass =
  "h-12 w-full rounded-[10px] border border-line-strong bg-white px-3.5 text-[16px] text-ink transition-colors outline-none placeholder:text-ink-subtle focus-visible:border-brand focus-visible:ring-3 focus-visible:ring-brand/20 disabled:cursor-not-allowed disabled:bg-surface aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive/20"

interface FieldProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  hint?: string
  error?: string
  disabled?: boolean
  autoComplete?: string
  placeholder?: string
  maxLength?: number
  type?: "text" | "email"
  inputMode?: "text" | "email"
}

function describedBy(id: string, hint?: string, error?: string): string | undefined {
  const ids = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean)
  return ids.length > 0 ? ids.join(" ") : undefined
}

export function TextField({
  id,
  label,
  value,
  onChange,
  hint,
  error,
  disabled,
  autoComplete,
  placeholder,
  maxLength,
  type = "text",
  inputMode,
}: FieldProps) {
  return (
    <div>
      <label htmlFor={id} className="block text-[14px] font-medium text-ink">
        {label}
      </label>
      <input
        id={id}
        name={id}
        type={type}
        inputMode={inputMode}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        placeholder={placeholder}
        maxLength={maxLength}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        className={cn(inputClass, "mt-2")}
      />
      <FieldMessages id={id} hint={hint} error={error} />
    </div>
  )
}

export function PasswordField({
  id,
  label,
  value,
  onChange,
  hint,
  error,
  disabled,
  autoComplete,
}: Omit<FieldProps, "type" | "inputMode" | "placeholder" | "maxLength">) {
  const [visible, setVisible] = useState(false)

  return (
    <div>
      <label htmlFor={id} className="block text-[14px] font-medium text-ink">
        {label}
      </label>
      <div className="relative mt-2">
        <input
          id={id}
          name={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
          className={cn(inputClass, "pr-12")}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          aria-controls={id}
          disabled={disabled}
          className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-[10px] text-ink-muted outline-none transition-colors hover:text-ink focus-visible:ring-3 focus-visible:ring-brand/30 disabled:opacity-50"
        >
          {visible ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
        </button>
      </div>
      <FieldMessages id={id} hint={hint} error={error} />
    </div>
  )
}

function FieldMessages({ id, hint, error }: { id: string; hint?: string; error?: string }) {
  return (
    <>
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-[13px] leading-snug text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-[13px] leading-snug font-medium text-destructive">
          {error}
        </p>
      )}
    </>
  )
}
