import Image from "next/image"
import { Check } from "lucide-react"

import { BookingBar } from "@/components/site/booking-bar"

const PAY_MARKS = [
  { src: "/images/pay/bkash.png", label: "bKash" },
  { src: "/images/pay/nagad.png", label: "Nagad" },
  { src: "/images/pay/rocket.png", label: "Rocket" },
  { src: "/images/pay/visa.png", label: "Visa" },
  { src: "/images/pay/mastercard.png", label: "Mastercard" },
]

const PROMISES = ["No overbooking, ever", "Instant PNR on payment"]

export function Hero() {
  return (
    <section className="relative isolate overflow-hidden bg-brand-dark">
      <Image
        src="/images/hero-window.jpg"
        alt="View of green hills and a waterfall through a train window"
        fill
        preload
        sizes="100vw"
        className="object-cover object-center"
      />
      <div aria-hidden className="absolute inset-0 bg-black/40 lg:bg-black/30" />

      <div className="relative mx-auto flex w-full max-w-[1440px] flex-col px-4 pt-12 pb-10 sm:px-6 lg:min-h-[732px] lg:px-6 lg:pt-[136px] lg:pb-16 xl:px-[120px]">
        <div className="mx-auto max-w-[680px] text-center">
          <h1 className="text-[34px] leading-[1.15] font-medium tracking-[-0.02em] text-balance text-white sm:text-[44px] lg:text-[60px] lg:leading-[1.2] lg:tracking-[-0.03em]">
            Book your Bangladesh train seat in minutes.
          </h1>
          <p className="mx-auto mt-4 max-w-[460px] text-[16px] leading-relaxed text-white sm:text-[18px] lg:mt-0 lg:leading-[28px]">
            Compare intercity trains, see live seats in every class and pay securely. No queues at the
            counter.
          </p>

          <div className="mt-8 flex flex-col items-center gap-3 lg:mt-10">
            <div className="flex items-center gap-2.5">
              <span className="text-[13px] font-medium text-white">Pay with</span>
              <ul className="flex items-center gap-1">
                {PAY_MARKS.map((mark) => (
                  <li key={mark.src}>
                    <Image
                      src={mark.src}
                      alt={mark.label}
                      width={34}
                      height={24}
                      className="h-6 w-[34px] rounded-[4px] object-cover"
                    />
                  </li>
                ))}
              </ul>
            </div>
            <ul className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
              {PROMISES.map((promise) => (
                <li key={promise} className="flex items-center gap-1.5">
                  <Check className="size-4 text-white" strokeWidth={2.5} />
                  <span className="text-[13px] leading-none font-medium text-white">{promise}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-10 lg:mt-20">
          <BookingBar />
        </div>
      </div>
    </section>
  )
}
