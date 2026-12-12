import { BadgeCheck, Star } from "lucide-react"

/**
 * Passenger reviews.
 *
 * This section is not in the Figma artboard (the landing page goes Hero → Features →
 * Popular routes → Kamalapur → Payment → FAQ → Closing CTA → Footer). It was requested
 * as a fourth section and built from the same tokens: brand green, Geist, 1px `line`
 * borders and the 14px card radius used by the booking bar.
 *
 * The quotes and names below are placeholder copy. Replace them with real, consented
 * customer reviews before launch.
 */
const REVIEWS = [
  {
    initials: "NJ",
    name: "Nusrat Jahan",
    route: "Dhaka → Sylhet",
    quote:
      "Booked two Shovan Chair seats for Eid at 11pm. The seats were locked the moment I paid and the ticket was in my account before I closed the tab.",
  },
  {
    initials: "TA",
    name: "Tanvir Ahmed",
    route: "Dhaka → Chattogram",
    quote:
      "The seat map showed exactly which berths were free, so I picked a lower one instead of guessing. bKash checkout took under a minute.",
  },
  {
    initials: "FI",
    name: "Farhana Islam",
    route: "Dhaka → Rajshahi",
    quote:
      "No calls, no counter, no “come back tomorrow”. I had my PNR the same evening and the guard scanned the QR at the platform.",
  },
]

export function Testimonials() {
  return (
    <section aria-labelledby="testimonials-heading" className="border-t border-line bg-white">
      <div className="mx-auto w-full max-w-[1440px] px-4 py-16 sm:px-6 lg:px-6 lg:py-24 xl:px-[120px]">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[560px]">
            <p className="text-[13px] font-medium text-brand">Reviews</p>
            <h2
              id="testimonials-heading"
              className="mt-3 text-[32px] leading-[1.2] font-medium tracking-[-0.02em] text-ink lg:text-[40px]"
            >
              Trusted by passengers who stopped queueing.
            </h2>
          </div>
          <div className="max-w-[380px] lg:pb-1.5">
            <p className="text-[16px] leading-relaxed text-ink-muted">
              Real trips, booked and paid online. No agent calls, no counter visits.
            </p>
            <p className="mt-4 inline-flex items-center gap-1.5 rounded-[10px] border border-brand-line bg-brand-tint px-3 py-2 text-[13px] font-medium text-brand-deep">
              <BadgeCheck className="size-4 text-brand" />
              Reviews from completed trips
            </p>
          </div>
        </div>

        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {REVIEWS.map((review) => (
            <li
              key={review.name}
              className="flex flex-col rounded-[14px] border border-line bg-white p-5"
            >
              <div className="flex gap-0.5" role="img" aria-label="Rated 5 out of 5">
                {Array.from({ length: 5 }, (_, index) => (
                  <Star
                    key={index}
                    aria-hidden
                    className="size-4 fill-gold text-gold"
                    strokeWidth={1.5}
                  />
                ))}
              </div>
              <blockquote className="mt-3 flex-1 text-[15px] leading-relaxed text-ink">
                {review.quote}
              </blockquote>
              <div className="mt-5 flex items-center gap-3 border-t border-line pt-4">
                <span
                  aria-hidden
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-tint text-[13px] font-semibold text-brand"
                >
                  {review.initials}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold text-ink">{review.name}</p>
                  <p className="truncate text-[13px] text-ink-muted">{review.route}</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
