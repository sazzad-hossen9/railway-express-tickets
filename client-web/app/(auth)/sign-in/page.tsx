import type { Metadata } from "next"

import { SignInForm } from "@/components/auth/sign-in-form"

export const metadata: Metadata = {
  title: "Log in · RailBondhu",
  description: "Log in to your RailBondhu account to manage bookings and tickets.",
  robots: { index: false, follow: false },
}

/**
 * Only same-origin paths are accepted as a post-login destination; a protocol-relative
 * `//evil.example` or an absolute URL would turn this into an open redirect.
 */
function safeNextPath(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/dashboard"
  return raw
}

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>
}) {
  const params = await searchParams
  return <SignInForm nextPath={safeNextPath(params.next)} />
}
