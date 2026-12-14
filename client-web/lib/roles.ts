/**
 * The three roles the API understands. Better Auth stores the role on `user.role`
 * and assigns `passenger` at sign-up; nothing in the browser may choose a role.
 */
export type UserRole = "passenger" | "counter_staff" | "admin"

export const USER_ROLES = ["passenger", "counter_staff", "admin"] as const satisfies readonly UserRole[]

export const ROLE_LABEL: Record<UserRole, string> = {
  passenger: "Passenger",
  counter_staff: "Counter staff",
  admin: "Administrator",
}

/** What each role may do, in the words used by the role picker and the dashboard. */
export const ROLE_SUMMARY: Record<UserRole, string> = {
  passenger: "Search trains, book seats and carry PNR tickets.",
  counter_staff: "Look up bookings, verify tickets and manage trains you created. No refund rights.",
  admin: "Manage the catalogue, bookings, refunds, payments and user roles.",
}

export function toUserRole(value: unknown): UserRole {
  return typeof value === "string" && (USER_ROLES as readonly string[]).includes(value)
    ? (value as UserRole)
    : "passenger"
}
