import type { LucideIcon } from "lucide-react"
import {
  Armchair,
  Banknote,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  MapPin,
  Route,
  ScanLine,
  Ticket,
  TrainFront,
  Undo2,
  Users,
} from "lucide-react"

import type { UserRole } from "@/lib/roles"

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  /** Match the path exactly (used for the overview, which prefixes every route). */
  exact?: boolean
  /** Short note shown under the label in the mobile drawer. */
  hint?: string
  /**
   * Roles that see this link. Omitted means every signed-in role. Hiding a link is
   * only navigation hygiene — pages and API routes enforce the same matrix.
   */
  roles?: readonly UserRole[]
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

const ADMIN_ONLY: readonly UserRole[] = ["admin"]
const ADMIN_OR_STAFF: readonly UserRole[] = ["admin", "counter_staff"]

/**
 * The dashboard surface described in SYSTEM_DESIGN.md, filtered by the role matrix
 * in SECURITY.md §4 (amended for trains: counter_staff may manage their own trains,
 * and the Users & roles link is shown to admins while its page remains open to all
 * signed-in accounts during the build).
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    items: [{ href: "/dashboard", label: "Overview", icon: LayoutDashboard, exact: true }],
  },
  {
    label: "Travelling",
    items: [
      {
        href: "/dashboard/bookings",
        label: "My bookings",
        icon: Ticket,
        roles: ["passenger"],
      },
    ],
  },
  {
    label: "Operations",
    items: [
      {
        href: "/dashboard/admin/bookings",
        label: "All bookings",
        icon: ClipboardList,
        roles: ADMIN_OR_STAFF,
      },
      { href: "/dashboard/admin/refunds", label: "Refunds", icon: Undo2, roles: ADMIN_ONLY },
      {
        href: "/dashboard/admin/payments",
        label: "Payment exceptions",
        icon: CreditCard,
        roles: ADMIN_ONLY,
      },
      {
        href: "/dashboard/staff/bookings",
        label: "Counter sales",
        icon: ScanLine,
        roles: ADMIN_OR_STAFF,
      },
    ],
  },
  {
    label: "Catalogue",
    items: [
      { href: "/dashboard/admin/stations", label: "Stations", icon: MapPin, roles: ADMIN_ONLY },
      { href: "/dashboard/admin/routes", label: "Routes", icon: Route, roles: ADMIN_ONLY },
      {
        href: "/dashboard/admin/trains",
        label: "Trains",
        icon: TrainFront,
        roles: ADMIN_OR_STAFF,
      },
      {
        href: "/dashboard/admin/coach-classes",
        label: "Coach classes",
        icon: Armchair,
        roles: ADMIN_ONLY,
      },
      {
        href: "/dashboard/admin/schedules",
        label: "Schedules",
        icon: CalendarClock,
        roles: ADMIN_ONLY,
      },
      { href: "/dashboard/admin/trips", label: "Trips", icon: CalendarDays, roles: ADMIN_ONLY },
      { href: "/dashboard/admin/fares", label: "Fares", icon: Banknote, roles: ADMIN_ONLY },
    ],
  },
  {
    label: "People",
    items: [{ href: "/dashboard/admin/users", label: "Users & roles", icon: Users, roles: ADMIN_ONLY }],
  },
]

/** Groups and links visible to one role; groups with no visible links are dropped. */
export function navGroupsForRole(role: UserRole): NavGroup[] {
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.roles || item.roles.includes(role)),
  })).filter((group) => group.items.length > 0)
}

export function isNavItemActive(pathname: string, item: NavItem): boolean {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`)
}

/** Label for the dashboard top bar, derived from the current route. */
export function activeNavItem(pathname: string, groups: NavGroup[] = NAV_GROUPS): NavItem | null {
  for (const group of groups) {
    for (const item of group.items) {
      if (isNavItemActive(pathname, item)) return item
    }
  }
  return null
}
