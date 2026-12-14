import Link from "next/link"
import { TrainFront } from "lucide-react"

/**
 * Shell for the auth screens (sign up, later sign in, verify, reset).
 *
 * It deliberately drops the marketing header and footer: the only navigation an
 * unauthenticated visitor needs while filling a form is the way back home.
 */
export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <div className="flex min-h-svh flex-col bg-surface scheme-light">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center justify-between px-4 sm:px-6 xl:px-[120px]">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="grid size-8 place-items-center rounded-[9px] bg-brand">
              <TrainFront className="size-5 text-white" strokeWidth={1.9} />
            </span>
            <span className="text-[17px] leading-none font-medium text-ink">RailBondhu</span>
          </Link>

          <Link
            href="/"
            className="text-[15px] font-medium text-ink-muted transition-colors hover:text-ink"
          >
            Back to home
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-start justify-center px-4 py-8 sm:px-6 sm:py-12 lg:items-center">
        {children}
      </main>

      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-1 px-4 py-4 text-[13px] text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-6 xl:px-[120px]">
          <p>© 2026 RailBondhu. Independent booking platform, not affiliated with Bangladesh Railway.</p>
          <p className="flex items-center gap-4">
            <Link href="/privacy" className="transition-colors hover:text-ink">
              Privacy
            </Link>
            <Link href="/terms" className="transition-colors hover:text-ink">
              Terms
            </Link>
          </p>
        </div>
      </footer>
    </div>
  )
}
