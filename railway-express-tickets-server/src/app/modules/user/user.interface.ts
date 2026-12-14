/** Roles owned by the Better Auth admin plugin (`D2`/`D4`, SECURITY.md §4). */
export type UserRole = "passenger" | "counter_staff" | "admin";

/** Shape of `GET /api/v1/me` (API_SPECIFICATION.md §3.1). */
export interface MeDto {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  emailVerified: boolean;
}
