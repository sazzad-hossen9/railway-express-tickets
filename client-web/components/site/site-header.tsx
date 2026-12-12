"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { Menu, TrainFront, X } from "lucide-react"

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
 */
export function SiteHeader() {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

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
              className="text-[15px] font-medium text-ink-muted transition-colors hover:text-ink"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-5 lg:flex">
          <Link href="/login" className="text-[15px] font-medium text-ink transition-opacity hover:opacity-70">
            Log in
          </Link>
          <Link
            href="/signup"
            className="grid h-[42px] w-[87px] place-items-center rounded-lg border border-line-strong text-[15px] font-medium text-ink transition-colors hover:bg-surface"
          >
            Sign up
          </Link>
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
                className="border-b border-line py-3.5 text-[15px] font-medium text-ink"
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="mt-4 flex items-center gap-3">
            <Link
              href="/login"
              onClick={() => setOpen(false)}
              className="grid h-11 flex-1 place-items-center rounded-lg border border-line-strong text-[15px] font-medium text-ink"
            >
              Log in
            </Link>
            <Link
              href="/signup"
              onClick={() => setOpen(false)}
              className="grid h-11 flex-1 place-items-center rounded-lg border border-line-strong text-[15px] font-medium text-ink"
            >
              Sign up
            </Link>
          </div>
        </div>
      )}
    </header>
  )
}
