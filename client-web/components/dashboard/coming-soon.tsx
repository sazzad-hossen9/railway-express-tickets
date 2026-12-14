import Link from "next/link"
import type { LucideIcon } from "lucide-react"
import { ArrowLeft, CircleDashed } from "lucide-react"

/**
 * Shared placeholder for dashboard screens that are scheduled but not implemented.
 * It states what the screen will hold and which task owns it, so a link never lands
 * on a blank page or a 404 while the sections are built one by one.
 */
export function ComingSoon({
  eyebrow,
  title,
  description,
  planned,
  task,
  icon: Icon,
}: Readonly<{
  eyebrow: string
  title: string
  description: string
  planned: string[]
  task: string
  icon: LucideIcon
}>) {
  return (
    <div className="max-w-[860px]">
      <p className="text-[12px] font-medium tracking-[0.12em] text-brand uppercase">{eyebrow}</p>
      <h1 className="mt-2 text-[28px] leading-[1.15] font-medium tracking-[-0.02em] text-ink lg:text-[34px]">
        {title}
      </h1>
      <p className="mt-3 max-w-[640px] text-[15px] leading-relaxed text-ink-muted">{description}</p>

      <section className="mt-7 overflow-hidden rounded-[14px] border border-line bg-white">
        <div className="flex items-start gap-4 border-b border-line px-5 py-5 sm:px-7">
          <span
            aria-hidden
            className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-brand-tint text-brand-deep"
          >
            <Icon className="size-5" strokeWidth={1.8} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15px] font-medium text-ink">Not built yet</h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-0.5 text-[11px] font-medium text-ink-muted">
                <CircleDashed className="size-3" aria-hidden />
                {task}
              </span>
            </div>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">
              The dashboard route and navigation exist; the screen itself arrives in a later step.
            </p>
          </div>
        </div>

        <div className="px-5 py-5 sm:px-7">
          <h3 className="text-[11px] font-semibold tracking-[0.12em] text-ink-muted uppercase">
            What this page will do
          </h3>
          <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {planned.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-[14px] leading-snug text-ink">
                <span
                  aria-hidden
                  className="mt-[7px] size-1.5 shrink-0 rounded-full bg-brand"
                />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <Link
        href="/dashboard"
        className="mt-6 inline-flex items-center gap-2 text-[14px] font-medium text-ink-muted transition-colors hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Back to overview
      </Link>
    </div>
  )
}
