import { Check } from "lucide-react"

import { cn } from "@/lib/utils"

const STEPS = [
  { number: 1, label: "Seats" },
  { number: 2, label: "Passengers" },
  { number: 3, label: "Payment" },
  { number: 4, label: "Ticket" },
] as const

/**
 * Booking progress strip from the Figma flow. `current` moves from 1 to 4; steps
 * after the current one stay neutral because their screens are gated by the API.
 */
export function BookingStepper({ current }: Readonly<{ current: 1 | 2 | 3 | 4 }>) {
  return (
    <nav aria-label="Booking progress" className="border-b border-line bg-white">
      <ol className="mx-auto flex w-full max-w-[1440px] items-center gap-1.5 px-4 py-3 sm:gap-2 sm:px-6 xl:px-[120px]">
        {STEPS.map((step, index) => {
          const completed = step.number < current
          const active = step.number === current

          return (
            <li key={step.number} className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
              <span
                aria-current={active ? "step" : undefined}
                className={cn(
                  "grid size-6 shrink-0 place-items-center rounded-full border text-[11px] font-medium",
                  completed && "border-brand bg-brand text-white",
                  active && "border-brand bg-brand text-white",
                  !completed && !active && "border-line-strong bg-white text-ink-subtle",
                )}
              >
                {completed ? (
                  <Check className="size-3.5" strokeWidth={2.8} aria-hidden />
                ) : (
                  step.number
                )}
              </span>
              <span
                className={cn(
                  "truncate text-[11px] font-medium sm:text-[12px]",
                  active && "text-ink",
                  completed && "text-brand",
                  !completed && !active && "text-ink-subtle",
                )}
              >
                {step.label}
              </span>
              {index < STEPS.length - 1 && (
                <span
                  aria-hidden
                  className={cn(
                    "ml-0.5 h-px min-w-2 flex-1",
                    completed ? "bg-brand-mid" : "bg-line",
                  )}
                />
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
