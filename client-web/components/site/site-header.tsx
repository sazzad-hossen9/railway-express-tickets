"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { Menu, TrainFront, X } from "lucide-react"

import { SignOutButton } from "@/components/auth/sign-out-button"
import { useSession } from "@/components/auth/session-provider"
import { initialsOf } from "@/lib/names"
import { cn } from "@/lib/utils"

const NAV_LINKS = [
  { href: "/search", label: "Search trains" },
  { href: "/routes", label: "Popular routes" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/help", label: "Help" },
]

/**
 * Sticky header from the landing artboard. The bar is solid at the top of the page and
 * turns translucent once the hero photo scrolls underneath it, which is what the file's
 * "blurs on scroll" note asks for.
 *
 * The right cluster is session-aware. The signed-in state comes from `/api/v1/me`, so
 * it is only ever as trusted as the API's answer; while that answer is pending the bar
 * shows a skeleton rather than a "Log in" link that would flash for a signed-in user.
 */
export function SiteHeader({ activeHref }: Readonly<{ activeHref?: string }>) {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const { user, status } = useSession()

  // The current section is passed by the page rather than read from `usePathname` so
  // the server and client render the same markup. It only styles the link; every
  // route still enforces its own session and role.
  const isActive = (href: string) => activeHref === href

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  return (
    <header
      className={cn(
        "sticky top-0 z-50 border-b border-line transition-colors",
        scrolled ? "bg-white/85 backdrop-blur-md" : "bg-white",
      )}
    >
      <div className="relative mx-auto flex h-[69px] w-full max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:h-[78px] lg:px-6 xl:px-[120px]">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          onClick={() => setOpen(false)}
        >
          <span className="grid size-7 place-items-center rounded-[7px] bg-brand lg:size-8 lg:rounded-[9px]">
            <TrainFront className="size-[17px] text-white lg:size-5" strokeWidth={1.9} />
          </span>
          <span className="text-[17px] leading-none font-medium text-ink">RailBondhu</span>
        </Link>

        <nav aria-label="Main" className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-9 lg:flex">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isActive(link.href) ? "page" : undefined}
              className={cn(
                "text-[15px] font-medium transition-colors hover:text-ink",
                isActive(link.href) ? "text-ink" : "text-ink-muted",
              )}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-5 lg:flex">
          {status === "loading" ? (
            <span
              aria-hidden
              className="block h-[42px] w-[212px] animate-pulse rounded-lg bg-surface-2 motion-reduce:animate-none"
            />
          ) : user ? (
            <>
              <Link
                href="/dashboard"
                aria-label="Open your dashboard"
                className="flex items-center gap-3 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span
                  aria-hidden
                  className="grid size-9 place-items-center rounded-full bg-brand-tint text-[12px] font-semibold text-brand-deep"
                >
                  {initialsOf(user.name)}
                </span>
                <span className="hidden max-w-[110px] truncate text-[15px] font-medium text-ink 3xl:inline">
                  {user.name}
                </span>
              </Link>
              <Link
                href="/bookings"
                aria-current={isActive("/bookings") ? "page" : undefined}
                className={cn(
                  "text-[15px] font-medium transition-colors hover:text-ink",
                  isActive("/bookings") ? "text-ink" : "text-ink-muted",
                )}
              >
                My bookings
              </Link>
              <Link
                href="/dashboard"
                className="grid h-[42px] place-items-center rounded-lg border border-line-strong px-4 text-[15px] font-medium text-ink transition-colors hover:bg-surface"
              >
                Dashboard
              </Link>
              <SignOutButton className="text-[15px] font-medium text-ink-muted transition-colors hover:text-ink disabled:opacity-60" />
            </>
          ) : (
            <>
              <Link
                href="/sign-in"
                className="text-[15px] font-medium text-ink transition-opacity hover:opacity-70"
              >
                Log in
              </Link>
              <Link
                href="/sign-up"
                className="grid h-[42px] w-[87px] place-items-center rounded-lg border border-line-strong text-[15px] font-medium text-ink transition-colors hover:bg-surface"
              >
                Sign up
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          className="grid size-11 place-items-center rounded-lg border border-line text-ink lg:hidden"
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      {open && (
        <div id="mobile-menu" className="border-t border-line bg-white px-4 pt-2 pb-5 lg:hidden">
          <nav aria-label="Mobile" className="flex flex-col">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                aria-current={isActive(link.href) ? "page" : undefined}
                className={cn(
                  "border-b border-line py-3.5 text-[15px] font-medium",
                  isActive(link.href) ? "text-brand" : "text-ink",
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {status === "loading" ? (
            <div className="mt-4 h-11 animate-pulse rounded-lg bg-surface-2 motion-reduce:animate-none" aria-hidden />
          ) : user ? (
            <>
              <div className="mt-4 flex items-center gap-3 border-b border-line pb-4">
                <span
                  aria-hidden
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-tint text-[13px] font-semibold text-brand-deep"
                >
                  {initialsOf(user.name)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-medium text-ink">{user.name}</p>
                  <p className="truncate text-[13px] text-ink-muted">{user.email}</p>
                </div>
              </div>
              <div className="mt-4 flex flex-col gap-2">
                <Link
                  href="/bookings"
                  onClick={() => setOpen(false)}
                  className="grid h-11 place-items-center rounded-lg border border-line-strong text-[15px] font-medium text-ink"
                >
                  My bookings
                </Link>
                <div className="flex items-center gap-3">
                  <Link
                    href="/dashboard"
                    onClick={() => setOpen(false)}
                    className="grid h-11 flex-1 place-items-center rounded-lg bg-brand text-[15px] font-medium text-white"
                  >
                    Dashboard
                  </Link>
                  <SignOutButton
                    className="grid h-11 flex-1 place-items-center rounded-lg border border-line-strong text-[15px] font-medium text-ink disabled:opacity-60"
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="mt-4 flex items-center gap-3">
              <Link
                href="/sign-in"
                onClick={() => setOpen(false)}
                className="grid h-11 flex-1 place-items-center rounded-lg border border-line-strong text-[15px] font-medium text-ink"
              >
                Log in
              </Link>
              <Link
                href="/sign-up"
                onClick={() => setOpen(false)}
                className="grid h-11 flex-1 place-items-center rounded-lg border border-line-strong text-[15px] font-medium text-ink"
              >
                Sign up
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  )
}
