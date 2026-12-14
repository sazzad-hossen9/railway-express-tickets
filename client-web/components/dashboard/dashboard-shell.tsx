"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import { ExternalLink, Menu, TrainFront, X } from "lucide-react"

import { SignOutButton } from "@/components/auth/sign-out-button"
import {
  activeNavItem,
  isNavItemActive,
  navGroupsForRole,
  type NavGroup,
} from "@/components/dashboard/dashboard-nav"
import type { Profile } from "@/lib/profile"
import { initialsOf } from "@/lib/names"
import { ROLE_LABEL } from "@/lib/roles"
import { cn } from "@/lib/utils"

/**
 * The application shell behind `/dashboard`.
 *
 * The session is loaded once by the server layout; this component only renders it.
 * Links are filtered by the same role matrix the pages and API enforce. Hiding a
 * link is not authorization — direct URLs hit a server guard and the API re-checks
 * every request.
 */
export function DashboardShell({
  user,
  children,
}: Readonly<{ user: Profile; children: React.ReactNode }>) {
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)
  const current = activeNavItem(pathname)
  const groups = navGroupsForRole(user.role)

  useEffect(() => {
    if (!menuOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [menuOpen])

  return (
    <div className="min-h-svh bg-surface scheme-light">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[272px] flex-col bg-brand-deep text-white lg:flex">
        <SidebarContent user={user} pathname={pathname} groups={groups} />
      </aside>

      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
            className="absolute inset-0 bg-ink/45 backdrop-blur-[2px]"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Dashboard menu"
            className="relative flex h-full w-[288px] max-w-[86vw] flex-col border-r border-white/10 bg-brand-deep text-white shadow-2xl"
          >
            <SidebarContent
              user={user}
              pathname={pathname}
              groups={groups}
              onNavigate={() => setMenuOpen(false)}
            />
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label="Close menu"
              className="absolute top-4 right-3 grid size-9 place-items-center rounded-lg text-white/70 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="size-5" />
            </button>
          </aside>
        </div>
      )}

      <div className="lg:pl-[272px]">
        <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur-md">
          <div className="flex h-[68px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open dashboard menu"
              aria-expanded={menuOpen}
              className="grid size-10 shrink-0 place-items-center rounded-lg border border-line text-ink lg:hidden"
            >
              <Menu className="size-5" />
            </button>

            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium tracking-[0.12em] text-ink-muted uppercase">
                Dashboard
              </p>
              <p className="truncate text-[15px] font-medium text-ink">
                {current?.label ?? "Overview"}
              </p>
            </div>

            <Link
              href="/"
              className="hidden items-center gap-1.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-ink-muted transition-colors hover:bg-surface hover:text-ink sm:inline-flex"
            >
              View site
              <ExternalLink className="size-3.5" aria-hidden />
            </Link>

            <div className="flex items-center gap-2.5 border-l border-line pl-3">
              <span
                aria-hidden
                className="grid size-9 place-items-center rounded-full bg-brand-tint text-[12px] font-semibold text-brand-deep"
              >
                {initialsOf(user.name)}
              </span>
              <div className="hidden min-w-0 sm:block">
                <p className="max-w-[160px] truncate text-[14px] font-medium text-ink">{user.name}</p>
                <p className="text-[12px] text-ink-muted">{ROLE_LABEL[user.role]}</p>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1180px] px-4 py-7 sm:px-6 lg:px-8 lg:py-10">
          {children}
        </main>
      </div>
    </div>
  )
}

function SidebarContent({
  user,
  pathname,
  groups,
  onNavigate,
}: Readonly<{
  user: Profile
  pathname: string
  groups: NavGroup[]
  onNavigate?: () => void
}>) {
  return (
    <>
      <div className="flex h-[68px] shrink-0 items-center gap-2.5 border-b border-white/10 px-5">
        <span className="grid size-8 place-items-center rounded-[9px] bg-white/12">
          <TrainFront className="size-5 text-white" strokeWidth={1.9} />
        </span>
        <div>
          <p className="text-[16px] leading-none font-medium text-white">RailBondhu</p>
          <p className="mt-1 text-[10px] font-medium tracking-[0.14em] text-white/50 uppercase">
            Workspace
          </p>
        </div>
      </div>

      <nav aria-label="Dashboard" className="flex-1 overflow-y-auto px-3 py-4">
        {groups.map((group) => (
          <div key={group.label} className="not-first:mt-5">
            <p className="px-3 pb-1.5 text-[10px] font-semibold tracking-[0.14em] text-white/40 uppercase">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = isNavItemActive(pathname, item)
                const Icon = item.icon
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-[14px] transition-colors",
                        active
                          ? "bg-white/12 font-medium text-white"
                          : "text-white/70 hover:bg-white/8 hover:text-white",
                      )}
                    >
                      <Icon
                        className={cn(
                          "size-[18px] shrink-0 transition-colors",
                          active ? "text-brand-pill" : "text-white/50 group-hover:text-white/80",
                        )}
                        strokeWidth={1.8}
                      />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {active && <span aria-hidden className="size-1.5 rounded-full bg-brand-pill" />}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-white/10 p-3">
        <div className="flex items-center gap-2.5 rounded-lg px-2 py-2">
          <span
            aria-hidden
            className="grid size-9 shrink-0 place-items-center rounded-full bg-white/12 text-[12px] font-semibold text-white"
          >
            {initialsOf(user.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-white">{user.name}</p>
            <p className="truncate text-[11px] text-white/50">{ROLE_LABEL[user.role]}</p>
          </div>
        </div>
        <SignOutButton
          showIcon
          className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-white/60 transition-colors hover:bg-white/8 hover:text-white disabled:opacity-60"
        />
      </div>
    </>
  )
}
