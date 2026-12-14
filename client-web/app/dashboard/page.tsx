import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import {
  BadgeCheck,
  ChevronRight,
  ClipboardList,
  ScanLine,
  ShieldCheck,
  Ticket,
  TrainFront,
  Users,
} from "lucide-react"

import { loadProfile } from "@/lib/profile"
import { firstNameOf, initialsOf } from "@/lib/names"
import { ROLE_LABEL, ROLE_SUMMARY, type UserRole } from "@/lib/roles"

export const metadata: Metadata = {
  title: "Dashboard · RailBondhu",
  description: "Your RailBondhu workspace: account, access and operations.",
  robots: { index: false, follow: false },
}

const ROLE_CAN: Record<UserRole, string[]> = {
  passenger: [
    "Search trains and choose a seat",
    "Pay through SSLCommerz",
    "Carry a PNR ticket on your phone",
  ],
  counter_staff: [
    "Look up a booking by PNR or phone",
    "Verify and reprint a ticket",
    "Add trains and manage only the ones you created",
  ],
  admin: [
    "Manage stations, routes, trains and fares",
    "Generate and cancel dated trips",
    "Review bookings, refunds and payment exceptions",
    "Change another user's role",
  ],
}

const QUICK_LINKS: {
  href: string
  label: string
  description: string
  icon: typeof Users
  roles?: readonly UserRole[]
}[] = [
  {
    href: "/dashboard/admin/users",
    label: "Users & roles",
    description: "Promote a passenger to counter staff or administrator.",
    icon: Users,
    roles: ["admin"],
  },
  {
    href: "/dashboard/admin/trains",
    label: "Trains",
    description: "Add a train or manage the ones you created.",
    icon: TrainFront,
    roles: ["admin", "counter_staff"],
  },
  {
    href: "/dashboard/admin/bookings",
    label: "All bookings",
    description: "Search the ledger by PNR, email or phone.",
    icon: ClipboardList,
    roles: ["admin", "counter_staff"],
  },
  {
    href: "/dashboard/bookings",
    label: "My bookings",
    description: "Your journeys, payments and tickets.",
    icon: Ticket,
    roles: ["passenger"],
  },
  {
    href: "/dashboard/staff/bookings",
    label: "Counter sales",
    description: "Verify a ticket and reprint it at the station.",
    icon: ScanLine,
    roles: ["admin", "counter_staff"],
  },
]

export default async function DashboardPage() {
  const user = await loadProfile()
  if (!user) redirect("/sign-in?next=/dashboard")

  const quickLinks = QUICK_LINKS.filter(
    (link) => !link.roles || link.roles.includes(user.role),
  )

  return (
    <div className="max-w-[1080px]">
      <header>
        <p className="text-[12px] font-medium tracking-[0.12em] text-brand uppercase">Overview</p>
        <h1 className="mt-2 text-[28px] leading-[1.15] font-medium tracking-[-0.02em] text-ink lg:text-[36px]">
          Good to see you, {firstNameOf(user.name)}.
        </h1>
        <p className="mt-3 max-w-[620px] text-[15px] leading-relaxed text-ink-muted">
          You&apos;re signed in as a {ROLE_LABEL[user.role].toLowerCase()}. {ROLE_SUMMARY[user.role]}
        </p>
      </header>

      <div className="mt-7 grid gap-4 sm:grid-cols-3">
        <StatCard label="Role" value={ROLE_LABEL[user.role]} note="Assigned by the API" />
        <StatCard
          label="Email"
          value={user.emailVerified ? "Verified" : "Not verified"}
          note={user.emailVerified ? "Ready for password reset" : "Verification is optional for booking"}
          verified={user.emailVerified}
        />
        <StatCard label="Account ID" value={`${user.id.slice(0, 8)}…`} note={user.email} mono />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <section className="overflow-hidden rounded-[14px] border border-line bg-white">
          <div className="border-b border-line px-5 py-4 sm:px-6">
            <h2 className="text-[15px] font-medium text-ink">Jump back in</h2>
            <p className="mt-1 text-[13px] text-ink-muted">
              Every screen is routed; sections still marked “Not built yet” arrive one by one.
            </p>
          </div>
          <ul className="divide-y divide-line">
            {quickLinks.map((link) => {
              const Icon = link.icon
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="group flex items-center gap-3.5 px-5 py-4 transition-colors hover:bg-surface sm:px-6"
                  >
                    <span
                      aria-hidden
                      className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-brand-tint text-brand-deep"
                    >
                      <Icon className="size-[18px]" strokeWidth={1.8} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-medium text-ink">{link.label}</span>
                      <span className="mt-0.5 block text-[13px] leading-snug text-ink-muted">
                        {link.description}
                      </span>
                    </span>
                    <ChevronRight
                      className="size-4 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>

        <div className="flex flex-col gap-4">
          <section className="rounded-[14px] border border-line bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="size-4 text-brand" aria-hidden />
                <h2 className="text-[15px] font-medium text-ink">Your access</h2>
              </div>
              <span className="rounded-full border border-brand-line bg-brand-tint px-2.5 py-0.5 text-[11px] font-medium text-brand-deep">
                {ROLE_LABEL[user.role]}
              </span>
            </div>
            <ul className="mt-4 space-y-2.5">
              {ROLE_CAN[user.role].map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-[13px] leading-snug text-ink">
                  <span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-full bg-brand" />
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-4 border-t border-line pt-3 text-[12px] leading-relaxed text-ink-muted">
              Role checks are enforced by the API on every action. This page only reflects them.
            </p>
          </section>

          <section className="rounded-[14px] border border-line bg-white p-5 sm:p-6">
            <div className="flex items-center gap-3.5">
              <span
                aria-hidden
                className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-tint text-[14px] font-semibold text-brand-deep"
              >
                {initialsOf(user.name)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[15px] font-medium text-ink">{user.name}</p>
                <p className="truncate text-[13px] text-ink-muted">{user.email}</p>
              </div>
            </div>

            <dl className="mt-4 space-y-2 border-t border-line pt-3 text-[13px]">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-muted">Email status</dt>
                <dd className="flex items-center gap-1.5 font-medium text-ink">
                  {user.emailVerified ? (
                    <>
                      <BadgeCheck className="size-3.5 text-brand" aria-hidden />
                      Verified
                    </>
                  ) : (
                    "Not verified"
                  )}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-muted">Account</dt>
                <dd className="font-mono text-[12px] text-ink">{user.id}</dd>
              </div>
            </dl>

            <Link
              href="/"
              className="mt-4 inline-flex text-[13px] font-medium text-brand underline-offset-2 hover:underline"
            >
              Back to the booking site
            </Link>
          </section>
        </div>
      </div>
    </div>
  )
}

function StatCard({
  label,
  value,
  note,
  verified,
  mono,
}: Readonly<{
  label: string
  value: string
  note: string
  verified?: boolean
  mono?: boolean
}>) {
  return (
    <div className="rounded-[14px] border border-line bg-white px-5 py-4">
      <p className="text-[11px] font-semibold tracking-[0.12em] text-ink-muted uppercase">{label}</p>
      <p
        className={`mt-2 flex items-center gap-1.5 text-[16px] font-medium text-ink ${mono ? "font-mono text-[14px]" : ""}`}
      >
        {verified && <BadgeCheck className="size-4 text-brand" aria-hidden />}
        <span className="truncate">{value}</span>
      </p>
      <p className="mt-1 truncate text-[12px] text-ink-muted">{note}</p>
    </div>
  )
}
