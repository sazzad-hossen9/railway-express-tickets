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

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  /** Match the path exactly (used for the overview, which prefixes every route). */
  exact?: boolean
  /** Short note shown under the label in the mobile drawer. */
  hint?: string
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

/**
 * The dashboard surface described in SYSTEM_DESIGN.md: passenger bookings, the
 * counter-sales view for staff, and the admin catalogue/operations screens.
 *
 * Every link is visible for now. `proxy.ts` and the page-level guards land later;
 * the API already enforces who may perform each action.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    items: [{ href: "/dashboard", label: "Overview", icon: LayoutDashboard, exact: true }],
  },
  {
    label: "Travelling",
    items: [{ href: "/dashboard/bookings", label: "My bookings", icon: Ticket }],
  },
  {
    label: "Operations",
    items: [
      { href: "/dashboard/admin/bookings", label: "All bookings", icon: ClipboardList },
      { href: "/dashboard/admin/refunds", label: "Refunds", icon: Undo2 },
      { href: "/dashboard/admin/payments", label: "Payment exceptions", icon: CreditCard },
      { href: "/dashboard/staff/bookings", label: "Counter sales", icon: ScanLine },
    ],
  },
  {
    label: "Catalogue",
    items: [
      { href: "/dashboard/admin/stations", label: "Stations", icon: MapPin },
      { href: "/dashboard/admin/routes", label: "Routes", icon: Route },
      { href: "/dashboard/admin/trains", label: "Trains", icon: TrainFront },
      { href: "/dashboard/admin/coach-classes", label: "Coach classes", icon: Armchair },
      { href: "/dashboard/admin/schedules", label: "Schedules", icon: CalendarClock },
      { href: "/dashboard/admin/trips", label: "Trips", icon: CalendarDays },
      { href: "/dashboard/admin/fares", label: "Fares", icon: Banknote },
    ],
  },
  {
    label: "People",
    items: [{ href: "/dashboard/admin/users", label: "Users & roles", icon: Users }],
  },
]

export function isNavItemActive(pathname: string, item: NavItem): boolean {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`)
}

/** Label for the dashboard top bar, derived from the current route. */
export function activeNavItem(pathname: string): NavItem | null {
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (isNavItemActive(pathname, item)) return item
    }
  }
  return null
}
