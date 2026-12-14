"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { LogOut } from "lucide-react"

import { useSession } from "@/components/auth/session-provider"

/**
 * Ends the session on the API origin, then sends the visitor home. Local session
 * state is already reset by `signOut`, so the header never keeps showing a stale user.
 */
export function SignOutButton({
  className,
  label = "Sign out",
  showIcon = false,
}: {
  className?: string
  label?: string
  showIcon?: boolean
}) {
  const router = useRouter()
  const { signOut } = useSession()
  const [pending, setPending] = useState(false)

  async function handleSignOut() {
    if (pending) return
    setPending(true)
    await signOut()
    router.replace("/")
    router.refresh()
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={pending}
      aria-busy={pending}
      className={className}
    >
      {showIcon && <LogOut className="size-4" aria-hidden />}
      {pending ? "Signing out…" : label}
    </button>
  )
}
