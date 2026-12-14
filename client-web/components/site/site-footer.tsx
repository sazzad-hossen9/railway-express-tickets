import Image from "next/image"
import Link from "next/link"
import { Lock, TrainFront } from "lucide-react"

const FOOTER_COLUMNS = [
  {
    title: "Travel",
    links: [
      { label: "Search trains", href: "/search" },
      { label: "My bookings", href: "/bookings" },
      { label: "Create an account", href: "/sign-up" },
    ],
  },
  {
    title: "Popular routes",
    links: [
      { label: "Dhaka → Chattogram", href: "/routes" },
      { label: "Dhaka → Cox's Bazar", href: "/routes" },
      { label: "Dhaka → Sylhet", href: "/routes" },
      { label: "Dhaka → Rajshahi", href: "/routes" },
    ],
  },
  {
    title: "Help",
    links: [
      { label: "How it works", href: "/how-it-works" },
      { label: "FAQ", href: "/help" },
      { label: "Refund policy", href: "/refunds" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "Privacy policy", href: "/privacy" },
      { label: "Terms of service", href: "/terms" },
    ],
  },
]

const SOCIAL_LINKS = [
  { label: "Facebook", href: "https://facebook.com" },
  { label: "Instagram", href: "https://instagram.com" },
  { label: "YouTube", href: "https://youtube.com" },
]

const PAY_MARKS = [
  { src: "/images/pay/bkash.png", label: "bKash" },
  { src: "/images/pay/nagad.png", label: "Nagad" },
  { src: "/images/pay/rocket.png", label: "Rocket" },
  { src: "/images/pay/visa.png", label: "Visa" },
  { src: "/images/pay/mastercard.png", label: "Mastercard" },
  { src: "/images/pay/amex.png", label: "American Express" },
  { src: "/images/pay/bank.png", label: "Bank transfer" },
]

export function SiteFooter() {
  return (
    <footer className="bg-white">
      <div className="mx-auto w-full max-w-[1440px] px-4 pt-12 sm:px-6 lg:px-6 lg:pt-[81px] lg:pb-8 xl:px-[120px]">
        <div className="flex flex-col gap-10 border-b border-line pb-10 lg:min-h-[188px] lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-[420px]">
            <div className="flex items-center gap-2.5">
              <span className="grid size-7 place-items-center rounded-[6px] bg-brand">
                <TrainFront className="size-[17px] text-white" strokeWidth={1.9} />
              </span>
              <span className="text-[20px] leading-none font-medium text-ink">RailBondhu</span>
            </div>
            <p className="mt-4 text-[16px] leading-relaxed text-ink-muted">
              Book intercity train seats across Bangladesh in a few taps. Real-time seat availability,
              secure payment and an instant PNR ticket.
            </p>
          </div>

          <div className="w-full lg:w-[460px]">
            <p className="text-[17px] font-medium text-ink">Eid and holiday rush alerts</p>
            <p className="mt-1.5 text-[14px] text-ink-muted">
              One email when booking opens for the busiest travel days. Nothing else.
            </p>
            {/* Wiring the subscribe mutation is a later milestone; the field is inert for now. */}
            <form className="mt-5 flex w-full max-w-[407px] items-center gap-2">
              <input
                type="email"
                name="email"
                required
                autoComplete="email"
                placeholder="Email address"
                aria-label="Email address"
                className="h-12 w-full min-w-0 flex-1 rounded-[10px] border border-line-strong bg-white px-4 text-[16px] text-ink outline-none placeholder:text-ink-subtle focus-visible:border-brand focus-visible:ring-3 focus-visible:ring-brand/20"
              />
              <button
                type="submit"
                className="h-[52px] w-[119px] shrink-0 rounded-[10px] bg-brand text-[14px] font-medium text-white transition-colors hover:bg-brand-dark"
              >
                Notify me
              </button>
            </form>
          </div>
        </div>

        <div className="grid gap-8 border-b border-line py-10 sm:grid-cols-2 lg:grid-cols-3 3xl:min-h-[249px] 3xl:grid-cols-[190px_220px_190px_190px_minmax(0,1fr)] 3xl:gap-8">
          {FOOTER_COLUMNS.map((column) => (
            <nav key={column.title} aria-label={column.title}>
              <p className="text-[13px] font-medium text-ink-muted">{column.title}</p>
              <ul className="mt-3 space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-[16px] text-ink transition-opacity hover:opacity-70"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          <div className="3xl:border-l 3xl:border-line 3xl:pl-[39px]">
            <p className="text-[13px] font-medium text-ink-muted">Support</p>
            <ul className="mt-3 space-y-2.5">
              <li className="text-[16px] text-ink">RailBondhu AI · 24/7</li>
              <li>
                <Link href="/help" className="text-[16px] text-ink transition-opacity hover:opacity-70">
                  Help centre
                </Link>
              </li>
              <li>
                <a
                  href="mailto:support@railbondhu.com"
                  className="text-[16px] text-ink transition-opacity hover:opacity-70"
                >
                  support@railbondhu.com
                </a>
              </li>
              <li className="flex gap-3">
                {SOCIAL_LINKS.map((social) => (
                  <a
                    key={social.label}
                    href={social.href}
                    className="text-[16px] text-ink-muted transition-colors hover:text-ink"
                    rel="noreferrer"
                    target="_blank"
                  >
                    {social.label}
                  </a>
                ))}
              </li>
            </ul>
          </div>
        </div>

        <div className="flex flex-col gap-4 py-6 lg:h-[73px] lg:flex-row lg:items-center lg:justify-between lg:py-0">
          <div className="flex items-center gap-3">
            <span className="text-[13px] font-medium text-ink-muted">Payments</span>
            <ul className="flex flex-wrap items-center gap-1.5">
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
          <p className="flex items-center gap-2 text-[14px] text-ink-muted">
            <Lock className="size-4" />
            Processed by SSLCommerz · No overbooking, ever
          </p>
        </div>
      </div>

      <div className="bg-surface">
        <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-2 px-4 py-5 sm:px-6 lg:h-[60px] lg:flex-row lg:items-center lg:justify-between lg:px-6 lg:py-0 xl:px-[120px]">
          <p className="text-[14px] text-ink-muted">
            © 2026 RailBondhu. Independent booking platform, not affiliated with Bangladesh Railway.
          </p>
          <p className="text-[14px] text-ink-muted">
            Photos: Wikimedia Commons contributors (CC BY-SA / CC BY / CC0)
          </p>
        </div>
      </div>
    </footer>
  )
}
