import { cache } from "react"
import { cookies } from "next/headers"

import type { UserRole } from "@/lib/roles"

/**
 * Server-side profile read. Next never verifies the session cookie itself
 * (ARCHITECTURE_RECONCILIATION.md §7), so it forwards the cookie to the API and
 * treats every failure as anonymous.
 *
 * `cache` memoises the call for one request, so a layout and the page inside it
 * share a single `/api/v1/me` round-trip.
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000"

export interface Profile {
  id: string
  name: string
  email: string
  role: UserRole
  emailVerified: boolean
}

export const loadProfile = cache(async (): Promise<Profile | null> => {
  const cookieStore = await cookies()

  try {
    const response = await fetch(`${API_URL}/api/v1/me`, {
      headers: { cookie: cookieStore.toString() },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    })

    if (response.status !== 200) return null

    const body = (await response.json()) as { data: Profile }
    return body.data
  } catch {
    return null
  }
})
