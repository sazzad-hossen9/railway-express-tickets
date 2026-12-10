# Railway Express — Client

Web application for the Railway Express intercity railway ticket platform, built with
Next.js 16 (App Router), TypeScript, Tailwind CSS and shadcn/ui.

> **Status: structure only.** Every source file in this repository is an empty placeholder
> (0 bytes). There is no `package.json`, no tooling configuration and no application code.
> Nothing here builds or runs yet. The configuration pass adds `package.json`, TypeScript,
> ESLint/Prettier, Tailwind/shadcn, Vitest and the API clients.

## Repository relationships

| Repository | Responsibility |
| --- | --- |
| `railway-express-tickets` | Planning and architecture authority: `docs/` and `AGENTS.md` |
| `railway-express-tickets-client` | This repository — browser UI, server components, auth client |
| `railway-express-tickets-server` | Express 5 API, the single Better Auth instance, MongoDB, jobs, contract source |

Before changing anything, read `../railway-express-tickets/AGENTS.md`, then the documents it
lists (PRD, SRS, system design, API specification, security, testing).

## Folder map

| Path | Purpose |
| --- | --- |
| `app/` | App Router. Route groups: `(public)`, `(auth)`, `(passenger)`, `(admin)`, `(staff)` |
| `app/(public)/trips/[tripId]` | Trip detail and seat map shell |
| `app/(public)/verify` | Ticket verifier; the token is read from the URL fragment |
| `app/(auth)/*` | Sign-in, sign-up, forgot password, reset password |
| `app/(passenger)/account/*` | My bookings, booking detail, checkout |
| `app/(admin)/admin/*` | Catalogue, fares, bookings and refund administration |
| `app/(staff)/staff/bookings` | Staff PNR lookup and reprint |
| `components/ui/` | shadcn/ui primitives (vendored source) |
| `components/seat-map/` | Keyboard-accessible seat grid |
| `components/booking/` | Payment countdown, fare summary, passenger form |
| `lib/api/` | Typed API clients: browser (`credentials: include`) and RSC (forwards the cookie) |
| `lib/` | Environment validation, BDT / Asia-Dhaka formatting, shared helpers |
| `hooks/` | Shared React hooks |
| `tests/` | Unit tests and Playwright end-to-end tests |
| `public/` | Static assets |

## Boundaries

- The browser and server components call the Express API directly; there is no BFF or proxy layer.
- This repository never holds `DATABASE_URL`, `BETTER_AUTH_SECRET`, gateway credentials or any
  other server secret. `NEXT_PUBLIC_*` values are public by definition.
- There is no `app/api/auth/**` route: the single Better Auth instance is hosted by the API.
- Authorization checks in the UI are never trusted; the API re-checks every request.
- `proxy.ts` is deliberately not part of this scaffold. When it is added it will perform
  optimistic cookie-presence redirects only, never authorization.

## Deferred to later passes

- `package.json`, `next.config.ts`, `tsconfig.json`, ESLint/Prettier, PostCSS, shadcn
  `components.json`, Vitest, `.nvmrc` — configuration pass.
- `lib/auth-client.ts`, `lib/session.ts`, `lib/redirect.ts` and the contents of `app/(auth)/*` —
  authentication phase.
- Playwright configuration and end-to-end tests — booking phase.

## Placeholder convention

Empty directories contain a 0-byte `.gitkeep`. All `.ts`, `.tsx` and `.css` files are
intentionally empty; they reserve the path and are implemented phase by phase.
