import type { Metadata } from "next"

import { Hero } from "@/components/site/hero"
import { SiteFooter } from "@/components/site/site-footer"
import { SiteHeader } from "@/components/site/site-header"
import { Testimonials } from "@/components/site/testimonials"

export const metadata: Metadata = {
  title: "RailBondhu — Book intercity train seats in Bangladesh",
  description:
    "Compare intercity trains, see live seat availability in every class and pay securely with bKash, Nagad, Rocket or card. Instant PNR on payment.",
}

/**
 * Landing page, section by section. Only the header, hero, reviews and footer are
 * built so far; Features, Popular routes, Kamalapur, Payment, FAQ and the closing CTA
 * follow in the next pass so each one can be reviewed on its own.
 */
export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main>
        <Hero />
        <Testimonials />
      </main>
      <SiteFooter />
    </>
  )
}
