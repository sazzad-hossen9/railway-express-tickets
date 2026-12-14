"use client"

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react"

import { authClient } from "@/lib/auth-client"
import type { UserRole } from "@/lib/roles"

/**
 * The browser's view of the session.
 *
 * Next cannot verify the session cookie itself, so every check goes to the API's
 * `GET /api/v1/me` with credentials. Any failure resolves to anonymous (fail closed),
 * which can only hide data — never grant it.
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000"
const PROFILE_TIMEOUT_MS = 6000

export type { UserRole }

export interface SessionUser {
  id: string
  name: string
  email: string
  role: UserRole
  emailVerified: boolean
}

type SessionStatus = "loading" | "authenticated" | "anonymous"

interface SessionContextValue {
  user: SessionUser | null
  status: SessionStatus
  refresh: () => Promise<SessionUser | null>
  signOut: () => Promise<void>
}

const SessionContext = createContext<SessionContextValue | null>(null)

async function fetchProfile(signal: AbortSignal): Promise<SessionUser | null> {
  const response = await fetch(`${API_URL}/api/v1/me`, {
    credentials: "include",
    cache: "no-store",
    signal,
  })

  if (response.status === 401) return null
  if (!response.ok) throw new Error(`Profile request failed: ${response.status}`)

  const body = (await response.json()) as { data: SessionUser }
  return body.data
}

export function SessionProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [status, setStatus] = useState<SessionStatus>("loading")
  const inFlight = useRef<AbortController | null>(null)

  const refresh = useCallback(async (): Promise<SessionUser | null> => {
    inFlight.current?.abort()
    const controller = new AbortController()
    inFlight.current = controller

    // Abort rather than wait forever: a hung profile call must not leave protected UI
    // looking authenticated. The flag separates a timeout from a superseded request.
    let timedOut = false
    const timeout = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, PROFILE_TIMEOUT_MS)

    try {
      const profile = await fetchProfile(controller.signal)
      setUser(profile)
      setStatus(profile ? "authenticated" : "anonymous")
      return profile
    } catch {
      // A newer refresh aborted this one: its result owns the state.
      if (controller.signal.aborted && !timedOut) return null

      setUser(null)
      setStatus("anonymous")
      return null
    } finally {
      clearTimeout(timeout)
    }
  }, [])

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    inFlight.current = controller

    fetchProfile(controller.signal)
      .then((profile) => {
        if (!active) return
        setUser(profile)
        setStatus(profile ? "authenticated" : "anonymous")
      })
      .catch(() => {
        if (!active) return
        setUser(null)
        setStatus("anonymous")
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [])

  const signOut = useCallback(async () => {
    // The API clears the cookie; local state is reset even if the call fails so the
    // UI never looks signed in when the browser has no usable session.
    await authClient.signOut().catch(() => undefined)
    setUser(null)
    setStatus("anonymous")
  }, [])

  return (
    <SessionContext.Provider value={{ user, status, refresh, signOut }}>
      {children}
    </SessionContext.Provider>
  )
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext)
  if (!context) throw new Error("useSession must be used inside <SessionProvider>")
  return context
}
