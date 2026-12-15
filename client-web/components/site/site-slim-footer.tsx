import Link from "next/link"

/**
 * Footer used by the results screen. The Figma "Results" frame ends with a single slim
 * strip instead of the marketing footer, so a search result stays above the fold.
 */
export function SiteSlimFooter() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-1.5 px-4 py-5 text-[12px] text-ink-muted sm:px-6 lg:flex-row lg:items-center lg:justify-between xl:px-[120px]">
        <p>
          © 2026 RailBondhu. Independent booking platform, not affiliated with Bangladesh
          Railway.
        </p>
        <p className="flex flex-wrap items-center gap-2">
          <Link href="/privacy" className="transition-colors hover:text-ink">
            Privacy
          </Link>
          <span aria-hidden>·</span>
          <Link href="/terms" className="transition-colors hover:text-ink">
            Terms
          </Link>
          <span aria-hidden>·</span>
          <Link href="/refunds" className="transition-colors hover:text-ink">
            Refund policy
          </Link>
        </p>
      </div>
    </footer>
  )
}
