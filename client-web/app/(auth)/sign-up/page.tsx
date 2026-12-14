import type { Metadata } from "next"

import { SignUpForm } from "@/components/auth/sign-up-form"

export const metadata: Metadata = {
  title: "Create your account · RailBondhu",
  description:
    "Create a free RailBondhu account to book intercity train seats, pay online and keep every PNR ticket in one place.",
  robots: { index: false, follow: false },
}

export default function SignUpPage() {
  return <SignUpForm />
}
