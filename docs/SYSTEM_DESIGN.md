# System Design — Railway Express

**Status:** Draft for approval · **Version:** 1.0 · **Date:** 2026-12-08
**Depends on:** `PRD.md`, `SRS.md` · **Wire contract:** `API_SPECIFICATION.md`

---

## 1. Architecture overview

```mermaid
flowchart LR
  subgraph Browser
    UI[React 19 / Next 16 client]
  end

  subgraph Web["railway-express-tickets-client — Next.js (Vercel)"]
    RSC[Server Components / Route Handlers]
    AC[Better Auth React client]
  end

  subgraph API["railway-express-tickets-server — Express 5 (container)"]
    AUTH[Better Auth server<br/>/api/auth/*]
    MW[Auth · CSRF · Rate limit · Validation]
    SVC[Domain services]
    JOB[Expiry sweeper · Trip generator]
  end

  subgraph Data["MongoDB Atlas replica set"]
    DB[(railway_express DB)]
  end

  GW[SSLCommerz]
  MAIL[Resend]

  UI -->|REST + session cookie| API
  UI -->|HTML/RSC| RSC
  UI -->|sign-in / sign-up| AUTH
  AC -.->|client SDK| AUTH
  RSC -->|REST, cookie forwarded| API
  AUTH --> DB
  API --> DB
  JOB --> DB
  API -->|init / validate / refund| GW
  GW -->|IPN POST| API
  API --> MAIL
```

### Decisions that shape everything

1. **Two runtimes, one parent domain.** `app.example.com` (Next) and `api.example.com` (Express) share a parent-domain session cookie. The browser talks to the REST API directly; server components reuse the same API.
2. **Better Auth runs only in the API** (ADR-024). The Express process owns the single instance and the native Mongo adapter, mounts `/api/auth/*` with `toNodeHandler`, and is the only issuer and verifier of sessions. Next uses the React client and checks identity through the API. There is no shared auth package and no second instance to drift.
3. **Availability is derived, not materialized.** There is no per-trip seat document and no pre-checkout hold. A seat is free when it has no active `BookingSeat`; reservations begin at booking creation. Uniqueness is enforced by a database index, not by read-then-write logic.
4. **Money is integer poisha.** No floats anywhere.
5. **Tickets are signed artefacts, not stored files.** PDFs are rendered on demand.
6. **Contracts cross a repository boundary.** Zod schemas live in the server repository and reach the client as a versioned artefact plus generated OpenAPI (ADR-014, `OD-1`).

## 2. Repository layout

Three repositories: two independent applications and one documentation/planning repository (ADR-023, `OD-6`). No npm workspaces, no shared lockfile.

### 2.1 Documentation repository — `railway-express-tickets`

```
railway-express-tickets/
├─ docs/
├─ AGENTS.md
└─ README.md
```

No application code lives here.

### 2.2 Client — `railway-express-tickets-client`

```
railway-express-tickets-client/
├─ app/
│  ├─ (public)/
│  ├─ (auth)/
│  ├─ (passenger)/
│  ├─ (admin)/
│  └─ (staff)/
├─ components/
├─ lib/
├─ proxy.ts
├─ tests/
└─ package.json
```

### 2.3 Server — `railway-express-tickets-server`

```
railway-express-tickets-server/
├─ src/
│  ├─ auth/
│  ├─ db/
│  ├─ http/
│  ├─ modules/
│  ├─ jobs/
│  ├─ infra/
│  └─ shared/
├─ contracts/
├─ migrations/
├─ tests/
└─ package.json
```

### Dependency rule

```
client ──▶ HTTP /api/v1 + /api/auth/*      (pinned contract artefact)
client ──▶ no MongoDB, no BETTER_AUTH_SECRET, no server imports
server ──▶ MongoDB (Mongoose domain + native adapter auth)
contracts ──▶ published from server; never imported by path across repos
```

A module may not import another module's repository or model. Cross-module reads go through a service function. Enforced by ESLint `no-restricted-imports` rules inside each repository. Cross-repository imports do not exist.

## 3. Frontend design (`railway-express-tickets-client`)

### 3.1 Structure

```
railway-express-tickets-client/
├─ app/
│  ├─ layout.tsx
│  ├─ page.tsx                          # search landing
│  ├─ (public)/
│  │  ├─ trips/[tripId]/page.tsx        # trip + seat map (RSC shell)
│  │  └─ verify/page.tsx               # ticket verifier (token in fragment)
│  ├─ (auth)/sign-in|sign-up|forgot-password|reset-password/page.tsx
│  ├─ (passenger)/account/
│  │  ├─ bookings/page.tsx
│  │  ├─ bookings/[id]/page.tsx         # includes payment countdown
│  │  └─ bookings/[id]/checkout/page.tsx
│  ├─ (admin)/admin/
│  │  ├─ stations|routes|trains|schedules|trips|fares/page.tsx
│  │  ├─ bookings/page.tsx
│  │  └─ refunds/page.tsx
│  └─ (staff)/staff/bookings/page.tsx
├─ components/
│  ├─ ui/                               # shadcn primitives
│  ├─ seat-map/                         # keyboard-accessible seat grid
│  └─ booking/                          # countdown, fare summary, passenger form
├─ lib/
│  ├─ api/client.ts                     # typed fetch, credentials: include
│  ├─ api/server.ts                     # RSC fetch, forwards cookie
│  ├─ auth-client.ts                    # createAuthClient + adminClient
│  ├─ session.ts                        # requireSession / requireRole via API
│  ├─ redirect.ts                       # same-origin redirectTo validation
│  └─ format.ts                         # BDT + Asia/Dhaka
├─ proxy.ts                             # optimistic redirects only (NOT authorization)
└─ tests/e2e/
```

There is no `app/api/auth/**` route: authentication is served by the API host. The client holds no database URI and no `BETTER_AUTH_SECRET`.

### 3.2 Rendering and data flow

| Surface | Strategy |
| --- | --- |
| Search results, trip detail | RSC fetch with `cache: 'no-store'`; public endpoints are separately CDN-cached for 30 s |
| Seat map | Client component, initial data from RSC, polls every 15 s with `AbortController` and pauses when the tab is hidden |
| Checkout / payment | Client component + server-validated totals; no optimistic confirmation |
| Admin tables | RSC + client-side pagination via REST |
| Auth pages | Better Auth client SDK; after sign-in, `router.replace(redirectTo)` validated to same-origin paths |

Server components forward the incoming `Cookie` header to `api.` and set `x-request-id`; they never call Mongo directly. The API's public read endpoints are reachable without auth, so RSC reads degrade gracefully for guests.

### 3.3 Authorization in the UI

`proxy.ts` may redirect unauthenticated users away from `/account` and `/admin` **as a UX optimization only** (Next.js 16 renamed middleware to Proxy, and its docs explicitly warn it is not an authorization layer). Every page and route handler calls `requireSession()` / `requireRole()` server-side. The API re-checks independently; UI checks are never trusted.

## 4. Backend design (`railway-express-tickets-server`)

### 4.1 Structure

```
railway-express-tickets-server/
├─ src/
│  ├─ index.ts                  # listen, graceful shutdown
│  ├─ app.ts                    # express app factory (testable)
│  ├─ config/env.ts             # Zod-validated env, fails fast
│  ├─ db/
│  │  ├─ mongoose.ts            # domain connection
│  │  └─ mongo-client.ts        # native client for the Better Auth adapter
│  ├─ auth/
│  │  ├─ auth.ts                # the single Better Auth instance
│  │  ├─ handler.ts             # toNodeHandler mount at /api/auth/*
│  │  ├─ session.ts             # getSession + requireRole helpers
│  │  └─ emails.ts              # Resend verification/reset callbacks
│  ├─ http/
│  │  ├─ middleware/            # requestId, logger, security, cors, csrf,
│  │  │                         # rateLimit, validate, idempotency, errorHandler
│  │  └─ router.ts              # /api/v1 mount points
│  ├─ modules/
│  │  ├─ catalog/               # stations, routes, trains, coaches, seats, schedules
│  │  ├─ inventory/             # trips, seat map, availability
│  │  ├─ booking/
│  │  ├─ payment/               # gateway adapter, ipn, validation, refunds
│  │  ├─ ticket/                # signing, pdf, verify
│  │  ├─ admin/
│  │  ├─ audit/
│  │  └─ me/
│  ├─ jobs/                     # sweeper, trip generation, email retry
│  ├─ infra/                    # sslcommerz client, resend mailer, logger, lease, clock
│  └─ shared/                   # errors, result types, pagination helpers
├─ contracts/                   # Zod source; published artefact (OD-1)
└─ tests/                       # unit, integration (memory replica set), contract
```

Each domain module owns:

```
booking/
├─ booking.routes.ts        # HTTP paths, middleware wiring
├─ booking.controller.ts    # parse → service → DTO (no business logic)
├─ booking.service.ts       # domain rules, transactions
├─ booking.repository.ts    # Mongoose queries, index-aware
├─ booking.model.ts         # schema + indexes
└─ booking.mapper.ts        # document → contract DTO
```

### 4.2 Layering rules

- **Controller**: HTTP only. No Mongoose, no gateway.
- **Service**: orchestrates, owns transactions, throws typed `AppError`s.
- **Repository**: only layer allowed to touch models; returns domain objects.
- **Infra adapters**: gateway/mailer/clock injected (constructor or factory) so tests can stub them.
- No circular dependencies; `shared/` depends on nothing.

### 4.3 Middleware chain (order matters)

```
requestId → pino logger → helmet → cors
→ /api/auth/* → toNodeHandler(auth)          # raw body, Better Auth owns validation
→ body parser (limit 100 kb) → rate limiter → auth (optional|required|role)
→ csrf (state-changing) → idempotency (where applicable) → zod validate
→ controller → errorHandler
```

The Better Auth mount must come **before** `express.json()`: a parsed body breaks its handlers. It is also outside the `/api/v1` idempotency, validation and CSRF middleware because Better Auth performs its own trusted-origin checks. CORS must run before both paths.

`auth` parses the session once per request and attaches `req.auth = { userId, role, sessionId }`. `requireRole` composes on top. Controllers never re-read cookies.

## 5. Key flows

### 5.1 Booking creation (reservation)

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant M as MongoDB
  B->>B: select seats (client-side, no server state)
  B->>A: POST /bookings {tripId, passengers[{seatId}], contact}
  A->>A: auth + validate + per-user limits + fares
  A->>M: transaction: insert Booking + BookingSeats(active:true)
  alt duplicate key on bookingseats
    M-->>A: E11000 (seat taken)
    A->>A: abort transaction
    A-->>B: 409 SEAT_UNAVAILABLE (nothing charged)
  else success
    M-->>A: committed
    A-->>B: 201 booking, PNR, expiresAt = now + 10m
  end
```

The partial unique index `{tripId, seatId} where active:true` is the final guarantee. A duplicate-key abort is mapped to `409`; the transaction rolls back the booking and all seat rows. Selection is free, so a lost race costs the passenger nothing.

### 5.2 Payment confirmation

```
POST /payments/ipn or /payments/callback/:outcome
  → find Payment by tran_id
  → if terminal, return 200 (idempotent)
  → call SSLCommerz validation API with val_id
  → verify status, amount, currency, tran_id
  → transaction: Booking PENDING_PAYMENT → CONFIRMED, Payment → SUCCESS, insert Ticket
  → 200 "OK" (gateway expects a plain ack)
```

If validation succeeds but the booking is no longer payable, mark `PAYMENT_EXCEPTION`, write a refund task, alert. The IPN endpoint authenticates **by validating with the gateway**, not by allowing a source IP list.

### 5.3 Cancellation

```
transaction:
  Booking CONFIRMED → CANCELLED (conditional update)
  BookingSeat.updateMany({bookingId}, {active:false})
  set refundEligible, cancelledAt, cancelledBy
after commit: enqueue email; audit log
```

## 6. Availability and caching

| Data | Freshness | Mechanism |
| --- | --- | --- |
| Trip search | 30 s | `Cache-Control: public, s-maxage=30, stale-while-revalidate=60`; CDN |
| Seat map | 5 s | `Cache-Control: no-cache` + client 15 s poll |
| Booking / payment | never | `no-store` |
| Admin lists | never | `no-store` |
| Stations/route metadata | 1 h | CDN + ETag |

Authenticated responses always bypass CDN (`Cache-Control: private, no-store`). No user data is placed in shared caches.

## 7. Background jobs

In-process jobs run inside the API container, guarded by a Mongo lease so only one replica executes (`jobleases` collection, `findOneAndUpdate` with `leaseUntil < now`).

| Job | Cadence | Work |
| --- | --- | --- |
| Expiry sweeper | 20 s | `PENDING_PAYMENT` older than `expiresAt` → `EXPIRED`, deactivate seats, audit |
| Trip generator | daily 02:00 Asia/Dhaka | Extend trip horizon to +30 days per active schedule |
| Payment reconciler | every 5 min | Payments `INITIATED` older than 20 min: query gateway, resolve orphan success/failure |
| Email outbox | 30 s | Retry failed sends with exponential backoff, max 5 attempts |
| Trip reminder | daily | Email passengers 24 h before departure (optional, feature-flagged) |

Jobs are idempotent, log a run record, and never throw unhandled rejections. A stuck job is visible in `/health/ready` (last-run age) and alerts.

## 8. Consistency and failure model

| Concern | Approach |
| --- | --- |
| Double booking | Unique indexes + transactions; not caches, not UI |
| Booking expiry vs payment | A booking reserves seats on insert; expiry is a conditional `PENDING_PAYMENT → EXPIRED` transition. |
| Payment vs expiry | Conditional state transition; late payments become exceptions, never confirmations |
| Partial failure | Transaction rollback; gateway calls are outside transactions and reconciled by state machine |
| Clock skew | DB `now` used for policy decisions; app clock only for display (`clock` abstraction injected for tests) |
| Retries | Only idempotent operations retried; gateway init retried with the same `tranId` |
| Duplicate requests | `Idempotency-Key` for booking/refund; gateway duplicates absorbed by state machine |

## 9. Security boundaries

- Public internet → Express: TLS, rate limits, strict CORS allowlist with credentials, Origin/Fetch-Metadata CSRF checks on state-changing routes.
- Next server → Express: same API surface, cookie forwarded; no privileged bypass (no "internal" header that skips auth).
- Express → MongoDB: least-privilege DB user, TLS, IP allowlist.
- Express → SSLCommerz: store credentials in env/secret manager; never exposed to the browser; callbacks re-validated server-side.
- Ticket QR: Ed25519 signature; private key only in API runtime.

Details and the threat model are in `SECURITY.md`.

## 10. Configuration

| Variable | App | Notes |
| --- | --- | --- |
| `DATABASE_URL` | server only | Replica set URI; least-privilege user |
| `BETTER_AUTH_SECRET` | server only | ≥ 32 bytes; never shipped to the client |
| `BETTER_AUTH_URL` | server only | `https://api.<domain>` |
| `AUTH_COOKIE_DOMAIN` | server only | `.example.com` placeholder (`D5` closed); unset in local dev |
| `TRUSTED_ORIGINS` | server only | Comma-separated; includes `https://app.<domain>` |
| `PREVIEW_AUTH_MODE` | server only | `bearer` in previews only; boot assertion refuses it in production |
| `SSLCZ_STORE_ID` / `SSLCZ_STORE_PASSWORD` | server only | Secret |
| `SSLCZ_SANDBOX` | server only | `true` in dev/staging |
| `WEB_APP_URL` | server | Callback and redirect targets |
| `RESEND_API_KEY` / `EMAIL_FROM` | server only | Secret + verified sender |
| `NEXT_PUBLIC_API_URL` | client only | Public API origin; no secret |
| `TICKET_SIGNING_PRIVATE_KEY` / `_PUBLIC_KEY` | server only | Ed25519, base64; public key also shipped to verifier |
| `LOG_LEVEL`, `SENTRY_DSN` | both | Ops |

All env is validated at boot with Zod; the process exits non-zero on missing/invalid values. `.env.example` is the canonical list (created during implementation).

## 11. Deployment topology

| Component | Target | Rationale |
| --- | --- | --- |
| Web | Vercel (or any Node host) | Native Next.js, edge CDN for public pages |
| API | Container host (Render/Railway/Fly/EKS) | Long-lived Express, cron-ish jobs, WebSocket-free |
| DB | MongoDB Atlas M10+, 3-node replica set | Transactions, PITR, managed backups |
| DNS/TLS | Cloudflare or host-managed | `app.` + `api.` under one parent domain for cookies |
| Secrets | Host secret store / Atlas secrets | No `.env` in images |

Scaling: web scales horizontally via CDN/RSC; API is stateless except the job lease, scaled 2–4 instances behind a load balancer; Mongo scales vertically first, then read replicas for search if needed (not in v1). Booking write throughput is bounded by single-document/transaction contention, which is acceptable at NFR-03.

### 11.1 Backups and disaster recovery

| Item | Policy |
| --- | --- |
| Continuous backup | Atlas Cloud Backup with PITR, 7-day window (upgrade to 30 days before launch if budget allows) |
| Snapshots | Daily automated snapshot, retained 30 days; monthly retained 12 months |
| Scope | All collections, including Better Auth `user`/`session`; encryption at rest |
| Restore targets | Staging (drill) and production (incident) — separate Atlas projects/credentials |
| RPO / RTO | ≤ 5 min / ≤ 1 h (NFR-05) |
| Drill cadence | Quarterly + before every major release: restore latest snapshot into staging, run smoke suite, record duration |
| Config backups | Infrastructure config, index migration list and env variable names versioned in git (no secret values) |
| Secret recovery | Break-glass procedure for gateway and signing keys documented in the ops runbook; keys stored in a manager with two custodians |
| Deletion safety | Production backups are never restored over production without a verified staging restore and an incident record |

## 12. Observability

- **Logs:** pino JSON with `requestId`, `userId` (never PII), `route`, `status`, `durationMs`, no bodies containing PII or secrets.
- **Traces:** OpenTelemetry HTTP + Mongo instrumentation; `traceId` propagated via `traceparent` and surfaced in errors.
- **Metrics:** request rate/latency/errors, seat conflicts, booking funnel counters, payment outcomes by gateway status, sweeper lag, job failures.
- **Alerts:** API 5xx > 2% for 5 min; p95 > 1 s; payment validation failures spike; payments stuck > 30 min; sweeper lag > 2 min; DB connections > 80%; certificate expiry < 14 days.
- **Dashboards:** funnel, inventory conflicts, gateway health, job health.

## 13. Risks and mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Gateway outage during peak | Lost sales | Pending bookings hold seats 10 min; retry; status page copy; reconciler resolves orphans |
| Session cookie rejected by the API | Users cannot act; auth appears broken | Single issuer in the API (ADR-024); server cookie-attribute tests plus a client E2E from the web origin |
| Mongo TTL latency | Stale idempotency/audit rows | TTL is used only for non-critical cleanup; availability never depends on it |
| Sweeper runs twice | Double expiry side effects | Conditional updates + lease; operations are idempotent |
| Seat-map polling load | DB pressure | 15 s poll, 5 s cache, compound indexes, cap 6 clients per trip dashboard |
| Admin error cancels wrong trip | Mass refunds | Two-step confirmation with trip summary, audit log, refund queue, no hard deletes |
| PII in logs | Compliance | Logging middleware redacts known fields; allowlist-based logging |

## 14. What we deliberately did not build

- Microservices, message broker, Redis, separate worker fleet — the unique-index + transaction model removes the need for distributed locks.
- Pre-checkout seat holds — v1 reserves at booking creation, so there is no separate lock collection or expiry job to operate (ADR-020).
- Per-trip seat documents or counters — they add write contention and drift, and still require the same unique index.
- Stored PDFs / object storage — tickets are deterministic renderings of booking state.
- GraphQL, tRPC, BFF proxy layer — one REST surface, versioned Zod contracts.
- Global Next.js middleware authorization — explicitly rejected by Next 16 guidance.
