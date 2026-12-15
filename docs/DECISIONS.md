# Engineering Decisions (ADR log) — Railway Express

**Status:** Draft for approval · **Version:** 1.0 · **Date:** 2026-12-08
**Format:** Context → Decision → Consequences → Alternatives. "Revisit when" defines the trigger to reopen an ADR.

Decisions marked **[assumption]** depend on an unconfirmed product input (see `PRD.md` §10).

---

## ADR-001 — Monorepo with npm workspaces — **Superseded by ADR-023**

**Status:** Superseded 2026-12-08. Kept for history; do not implement.
**Context:** Two deployables (Next web, Express API) share request schemas, error codes, money helpers and the auth factory. Separate repos caused drift in the team's previous project.
**Decision:** One repository, npm workspaces: `apps/web`, `apps/api`, `packages/contracts`, `packages/auth-config`. One lockfile, one CI.
**Consequences:** Atomic contract changes; a shared TypeScript base config; slightly larger CI. No Nx/Turborepo (no build graph need). Deploys remain independent per app.
**Why superseded:** The project now requires two completely independent repositories (separate Git, `package.json`, lockfile, CI, environments). Contract drift is handled by a versioned artefact instead of workspaces.
**Alternatives rejected:** Two repos (drift), Nx (overhead), single Next app with API routes (violates the required Express backend).
**Revisit when:** Build times exceed ~10 min or a third deployable appears.

## ADR-002 — Better Auth lives in Next; the API verifies with the same config factory — **Superseded by ADR-024**

**Status:** Superseded 2026-12-08. Kept for history; do not implement.
**Context:** Better Auth 1.7's official Next integration mounts `/api/auth/*` and manages sessions in MongoDB. The Express API still needs to authorize every request. The Mongo adapter is native-driver only (Mongoose unsupported), and the docs' documented cross-origin options are cross-subdomain cookies, `trustedOrigins`, and the bearer plugin.
**Decision:** Next mounts Better Auth and issues parent-domain cookies. `packages/auth-config` exports one `createAuth()` used by both apps; the API builds its own instance solely for `auth.api.getSession({ headers })`. A CI contract test signs in on the web origin and replays the cookie against the API.
**Consequences:** Single issuer, first-party cookies, no token minting. Two instances must never drift — enforced by the shared package and the contract test. The API needs `BETTER_AUTH_SECRET` and DB access.
**Why superseded:** The confirmed architecture requires the single Better Auth instance to run in the Express API, with Next using only the React client. This removes the two-instance drift problem entirely.
**Alternatives rejected:** Better Auth in Express with Next proxying (works, but goes against official Next guidance and complicates RSC sessions); BFF token exchange (custom crypto); bearer-in-localStorage (XSS exposure).
**Revisit when:** Deployment cannot use a shared parent domain, or Better Auth publishes a first-class cross-service session verifier.

## ADR-003 — Browser calls the REST API directly

**Context:** Requirement is a REST API; the web app also renders server-side. A BFF proxy would hide the API but add a hop, a second auth surface, and latency.
**Decision:** Browser → `api.` with `credentials: include`; RSC → `api.` forwarding the incoming cookie. CORS allowlist + Origin/Fetch-Metadata CSRF checks on the API. No privileged internal bypass header.
**Consequences:** One authorization surface; the API is public and must be hardened (rate limits, CORS, CSRF). Public reads can be CDN-cached; authenticated responses are `private, no-store`.
**Alternatives rejected:** Next BFF proxy (extra hop, duplicate routing), same-origin rewrite (still a proxy, hides API but adds operational coupling).
**Revisit when:** The API must be private for compliance, or CSRF/CORS complexity causes incidents.

## ADR-004 — Availability is derived; no seat counters or per-trip seat documents

**Context:** Counters (`seatsRemaining--`) race and drift; per-trip seat rows multiply storage and still need a unique index to be correct.
**Decision:** Static `seats` per coach. A seat is available if there is no active `BookingSeat`. Correctness is enforced by the partial unique index on `bookingseats`; availability is a query.
**Consequences:** Simple writes, no counter reconciliation, natural audit of released seats. Seat-map queries diff two indexed sets (< 600 seats/train). Segment-wise availability is not possible without a schema change.
**Alternatives rejected:** Counter documents (lost updates), per-trip inventory materialization (write amplification).
**Revisit when:** Segment-wise sales are added (this ADR's successor) or a train exceeds ~2,000 seats.

## ADR-005 — One time-boxed phase: reservation at booking creation (10 min to pay)

**Context:** Passengers need time to enter details and pay, but abandoned checkouts must not block inventory. Two stacked timers (selection hold + payment window) add a collection, an expiry job and a second failure mode for no additional guarantee.
**Decision:** Seat selection is client-side only. `Booking(PENDING_PAYMENT)` is created atomically with its `BookingSeat` rows and a **10-minute** payment window. Both the reservation and its expiry are server-authoritative.
**Consequences:** One mechanism, one timer, one expiry job. Abandoned tabs hold nothing; only committed bookings hold seats, and for at most 10 minutes. Late payment after expiry is an explicit exception/refund path.
**Alternatives rejected:** Separate pre-checkout lock (superseded by ADR-020), longer payment window (more inventory denial), pay-first with refunds on conflict (charges passengers for seats that were never reserved).
**Revisit when:** Conversion data shows 10 minutes is too short for the dominant payment method.

## ADR-006 — MongoDB transactions + unique indexes instead of distributed locks

**Context:** Seat booking is a classic race. Redis locks add a second source of truth and fail-open risks.
**Decision:** Rely on a transaction plus the partial unique index `bookingseats {tripId, seatId} where active:true`; duplicate-key aborts are mapped to `409`. Redis is not part of v1.
**Consequences:** Requires a replica set (Atlas provides it); write conflicts are retried once and surfaced as `409`. No extra infrastructure. Transaction scope excludes HTTP calls.
**Alternatives rejected:** Redis/Redlock (complexity, split brain), application-level mutex (multi-instance unsafe).
**Revisit when:** Write contention becomes a measured bottleneck at > 200 bookings/s.

## ADR-007 — Integer poisha for money

**Context:** Floating point and `Decimal128` both invite mistakes; the gateway expects a 2-decimal string.
**Decision:** Store `amountPoisha` as an integer; convert at the gateway boundary with `toFixed(2)`; display via `Intl`.
**Consequences:** Exact arithmetic and comparison; explicit conversion tests; minimum 10 BDT enforced by fare validation.
**Alternatives rejected:** `Decimal128` (serialization overhead), floats (inexact), strings (sorting/summing pain).
**Revisit when:** Multi-currency is required (add currency + minor-unit metadata).

## ADR-008 — Custom typed SSLCommerz adapter over the untyped SDK

**Context:** The official `sslcommerz-lts` package has no TypeScript types, depends on `node-fetch@2`, and provides no signature verification. It also hides the raw payloads needed for reconciliation.
**Decision:** Implement a small adapter (`infra/sslcommerz`) using native `fetch` and `URLSearchParams`, behind an interface, with fixtures for tests. Implement the documented MD5 signature check in-house.
**Consequences:** ~150 lines to own; full control of timeouts, logging and error mapping; no ESM/CJS friction. Must track gateway API changes manually.
**Alternatives rejected:** Untyped SDK (runtime surprises), community packages (unmaintained).
**Revisit when:** SSLCommerz ships a maintained TypeScript SDK with signature helpers.

## ADR-009 — Confirmation only after server-side validation

**Context:** Redirect/IPN payloads are attacker-influenced and the gateway's `verify_sign` is MD5.
**Decision:** Confirmation requires a successful `val_id` validation call plus exact `tranId`/amount/currency/`store_id` checks. Signature check is defense in depth. Duplicate events are idempotent.
**Consequences:** One extra gateway call per confirmation; confirmation latency depends on the gateway; timeouts leave the booking pending and are retried by IPN/reconciler.
**Alternatives rejected:** Trusting redirect fields (forgery), trusting `verify_sign` alone (weak MD5, no amount proof).
**Revisit when:** Gateway offers signed webhooks with asymmetric keys.

## ADR-010 — Tickets are signed, not stored artefacts

**Context:** PDFs in object storage drift from booking state and complicate revocation.
**Decision:** Canonical JSON + Ed25519 signature; QR contains a URL fragment with the token; PDF rendered on demand.
**Consequences:** No storage cost, always reflects current state, offline-verifiable signature. Rendering cost per download (~50 ms). Key rotation needs a `kid` and an overlap window.
**Alternatives rejected:** Stored PDFs (drift), JWT with HMAC (symmetric key on verifiers), unsigned QR (forgery).
**Revisit when:** Ticketing needs offline gate hardware with bundled keys (extend, don't replace).

## ADR-011 — In-process jobs with a Mongo lease

**Context:** Expiry sweeps, reconciliation and outbox retries are small periodic tasks. A queue/worker fleet is disproportionate.
**Decision:** Jobs run inside API instances, guarded by a `jobleases` document so one replica executes. Jobs are idempotent and report freshness on `/health/ready`.
**Consequences:** No extra infrastructure; API restarts pause jobs briefly; a stuck job is visible via alerts. Not suitable for long-running work.
**Alternatives rejected:** BullMQ/Redis (new infra), separate worker service (ops overhead), Atlas Triggers (limited logic/testing).
**Revisit when:** Jobs exceed ~30 s or need independent scaling.

## ADR-012 — Segment-wise inventory is deferred

**Context:** Real railways reuse a seat across journey segments. Supporting it changes availability, pricing, locking and ticket semantics.
**Decision:** v1 sells the full trip only; `fromSeq/toSeq` are recorded on bookings/booking seats so the model can evolve. **[assumption A2]**
**Consequences:** Simpler correctness and UX; lower seat utilisation. Adding segments later requires per-segment availability queries and index changes.
**Alternatives rejected:** Building segment inventory now (large scope, high bug risk).
**Revisit when:** Utilisation data justifies it or the operator requires it for launch.

## ADR-013 — Manual refunds in v1

**Context:** Gateway refunds require the server's public IP to be allowlisted and add reconciliation states.
**Decision:** Cancellations record eligibility; an admin executes the refund in the gateway dashboard and records the reference. The `Refund` schema already supports `GATEWAY` for Phase 2. **[assumption A7]**
**Consequences:** Lower automation risk; refunds are slower and depend on staff. Every refund is audited and idempotent by `refundTransId`.
**Alternatives rejected:** Full automation on day one (needs production IP registration, more failure modes).
**Revisit when:** Refund volume exceeds ~20/day or the IP is allowlisted.

## ADR-014 — Zod contracts + generated OpenAPI, distributed as a versioned artefact

**Context:** An app and a document are two languages of truth that drift. The client and server are now separate repositories, so a workspace package is not available.
**Decision:** The **server repository** owns the Zod schemas under `contracts/`; types are inferred; OpenAPI 3.1 is generated in CI and diffed. The same release publishes a versioned contract artefact (private package and/or `openapi.json`) that the client pins. Docs examples are tested. The exact distribution mechanism is open decision `OD-1`.
**Consequences:** Single source for runtime validation and types on the server; the client consumes a pinned version; schema changes are visible in review. Adds a publish/version step and requires coordinated rollout for breaking changes.
**Alternatives rejected:** Hand-written OpenAPI (drifts), io-ts (less ergonomic), no runtime validation (unsafe), workspace package (not possible across repositories).
**Revisit when:** A non-TypeScript client needs code generation (OpenAPI is already there), or the publish pipeline becomes a delivery bottleneck.

## ADR-015 — Next.js caching: CDN for public, `no-store` for authenticated

**Context:** Next 16 changes caching defaults and introduces Cache Components. Booking data must never be stale or shared.
**Decision:** Public search uses HTTP `s-maxage` at the CDN; authenticated routes and route handlers use `no-store`; no `use cache` on booking/payment reads. `proxy.ts` only performs optimistic redirects.
**Consequences:** Predictable freshness; slightly higher origin load (acceptable at NFR-03). Avoids accidental cross-user caching.
**Alternatives rejected:** `use cache` everywhere (staleness/PII risk), ISR for trip pages (seat availability changes constantly).
**Revisit when:** Cache Components become the default and can be applied per-segment with PII-safe keys.

## ADR-016 — Single region, Atlas, managed backups

**Context:** Availability target is 99.5%, RPO 5 min, RTO 1 h; the team is small.
**Decision:** One region close to Bangladesh (Singapore/Mumbai), Atlas replica set with continuous backup + daily snapshots, web on Vercel, API on a container host.
**Consequences:** Simple operations and cost; a regional outage takes the platform down; restore drills are mandatory.
**Alternatives rejected:** Multi-region active-active (cost, consistency complexity).
**Revisit when:** Uptime target rises to 99.9% or regulation requires in-country hosting.

## ADR-017 — Roles: passenger, counter_staff, admin

**Context:** The product needs operators, but counter sales introduce cash handling and shift workflows.
**Decision:** Ship three roles; `counter_staff` can only read bookings and reprint/verify tickets. Counter sales, price overrides and refunds remain admin-only. **[assumption A1/A9]**
**Consequences:** Clear least privilege; staff accounts provisioned by admins; no cash reconciliation in v1.
**Alternatives rejected:** Passenger/admin only (blocks gate operations), full counter POS (scope).
**Revisit when:** Counter sales are required (adds payment/cash modules).

## ADR-018 — Email via outbox, best-effort

**Context:** Confirmation email is important but must not block payment confirmation.
**Decision:** Write an `emailoutbox` row in the confirmation transaction; a job sends with retries and backoff through **Resend**. Failures are visible, not fatal.
**Consequences:** No lost confirmations due to provider outages; emails may arrive late; in-app ticket is always authoritative.
**Alternatives rejected:** Synchronous send (latency, failure coupling), no email (poor UX).
**Revisit when:** SMS/push is added (same outbox, new channel).

## ADR-019 — No global route guard; authorization is per page and per endpoint

**Context:** Next.js 16 docs state Proxy (formerly middleware) is not an authorization layer; the team's previous app had inconsistent redirects.
**Decision:** `proxy.ts` does optimistic redirects only. Every page calls `requireSession`/`requireRole`; every API route enforces auth itself.
**Consequences:** Slightly repetitive checks, but explicit and testable. Redirect targets are centralized in one helper (`/sign-in?redirectTo=` validated same-origin).
**Alternatives rejected:** Middleware-only auth (bypassable, discouraged), NextAuth-style global guard (not applicable).
**Revisit when:** Next provides a first-class, server-verified authorization primitive.

## ADR-020 — No pre-checkout seat hold in v1

**Context:** The first draft had a `SeatLock` collection with an 8-minute TTL, extendable once, converted into a booking. It solved selection loss during sign-in but introduced a second inventory mechanism, a second expiry path, and a whole collection to operate. The product direction is "buy based on availability, payment completes the sale"; a timed cart is not a launch requirement.
**Decision:** Remove `SeatLock` and all seat-lock endpoints. Selection is client-side state. `POST /bookings` atomically reserves seats via the partial unique index and starts a 10-minute payment window. A lost race returns `409 SEAT_UNAVAILABLE` before any payment, so no refund is needed. **[assumption A12]**
**Consequences:** One collection and one expiry job fewer; simpler UX (no countdown before checkout); a passenger can lose a selection to a faster buyer, which is disclosed in the UI. A user who abandons checkout holds nothing. `BR-09` (2 unpaid bookings, 10 active seats) bounds abuse.
**Alternatives rejected:** Keep both timers (complexity without a launch need); pay-first then refund on conflict (charges for unreserved seats, adds refund load).
**Revisit when:** Data shows selection loss at checkout is a material conversion problem; add holds as a separate collection with `{tripId, seatId}` unique — never a counter.

## ADR-021 — MongoDB confirmed despite the relational shape of booking data

**Context:** Bookings, payments and refunds are relational and financial; the architecture review scored PostgreSQL higher on integrity tooling (CHECK constraints, `numeric`, mature reporting) and flagged that MongoDB requires discipline to keep money and state transitions safe. The team has prior MongoDB experience and explicitly selected it.
**Decision:** Keep MongoDB (Atlas replica set) with Mongoose for domain collections and the Better Auth native-driver adapter. Compensate with the controls already specified: integer poisha, schema validation at the Mongoose layer, partial unique indexes, transactions for every state change, append-only `auditlogs`, and server-computed amounts.
**Consequences:** Team velocity and operational familiarity win over marginal integrity tooling. Financial reporting is kept out of the operational schema (export to a warehouse/reporting store when needed). Schema validation must be treated as a hard requirement, not optional.
**Alternatives rejected:** PostgreSQL (better fit for financial integrity, but a stack switch with no team experience and no requirement forcing it).
**Revisit when:** Reporting/audit requirements demand SQL semantics, or a data-integrity incident traces to schema flexibility.

## ADR-022 — Stack validated by architecture review

**Context:** Before implementation, the five contested choices were reviewed against official docs and the product's integrity requirements: MongoDB, Better Auth, shadcn/ui, Vercel for the web tier, and separate client/server deployments.
**Decision:** Retain all five with the guardrails below.
- **MongoDB:** accepted (ADR-021); replica set required for transactions.
- **Better Auth:** accepted (ADR-024); the single instance runs in the Express API; the Mongo adapter is native-driver only; Next uses the React client only; admin plugin for roles.
- **shadcn/ui:** accepted; components are vendored source, so upgrades are manual and must be reviewed, not blind-copied.
- **Vercel (web):** accepted for the Next tier; it is not used for the Express API or long-running jobs. Cold starts and function duration are irrelevant because jobs run in the API process (ADR-011).
- **Separate deployments:** accepted (ADR-023); the API has its own host, CORS allowlist, and health checks. The shared surface is the HTTP/OpenAPI contract plus the token signing keys, not a package or the auth secret; the auth secret exists only on the server.
**Consequences:** Each tier scales and fails independently; the cost is two deploy pipelines, a versioned contract artefact and a shared-domain cookie requirement (D5).
**Alternatives rejected:** Single monolith on one host (simpler deploys, couples scaling and failure domains); all-Vercel including the API (Express long-running jobs and Mongo connections fit poorly).
**Revisit when:** Operational overhead of two pipelines outweighs the isolation benefit, or either tier's platform limits are hit.

## ADR-023 — Two independent repositories

**Context:** The project requires two deployables with separate Git repositories, dependency graphs, CI pipelines, environment variables and release cadences. The previous monorepo decision (ADR-001) bundled them, but the client and server teams/owners now want independent history and deployment.
**Decision:** Maintain `railway-express-tickets-client` (Next.js) and `railway-express-tickets-server` (Express) as independent Git repositories. Each has its own `package.json`, lockfile, TypeScript/ESLint config, `.env.example`, CI and deployment. No npm workspaces, no local workspace packages, no shared lockfile. The existing `railway-express-tickets` repository remains the planning/documentation authority unless `OD-6` changes it.
**Consequences:** Independent releases and failure domains; duplicated tooling configuration; contract changes require an explicit versioned release (ADR-014, OD-1). The client must never receive server secrets.
**Alternatives rejected:** Monorepo (ADR-001, rejected by the confirmed decision), git submodules (poor DX), copying shared code (drift).
**Revisit when:** Coordination overhead or duplicated tooling becomes the dominant delivery cost, or a third application appears.

## ADR-024 — Better Auth is hosted in the Express API

**Context:** Better Auth must be the only authentication system. It supports an official Express/Node integration (`toNodeHandler`) and a React client. Hosting it in Next (ADR-002) required two config instances and a shared package, and left the API as a verifier of someone else's cookie. The confirmed architecture makes the API the single issuer and verifier.
**Decision:** Run exactly one Better Auth server instance in the Express API. Mount it at `/api/auth/*` with `toNodeHandler`, **before** the JSON body parser and with CORS applied before it. Use the official MongoDB adapter on a native `MongoClient`; use Mongoose only for domain data. The client uses `createAuthClient` from `better-auth/react` and never imports the server instance or the auth secret. Session checks in the API use `auth.api.getSession({ headers })`; Next server components check identity by calling an API endpoint (`/api/v1/me`) with the forwarded cookie. `nextCookies()` is not used. `trustedOrigins` contains the client origin(s); the cookie is issued on the shared parent domain.
**Consequences:** One issuer and one verification implementation; the auth secret exists only on the server; Next has no auth server, no DB driver and no local session verification. Protected pages depend on API availability and must fail closed. Auth endpoints, including admin plugin routes, are part of the API's public security surface (CORS, rate limits, MFA decision). Preview deployments need a shared parent domain or a documented fallback.
**Alternatives rejected:** Next-hosted auth (ADR-002, superseded), BFF token exchange (custom crypto), bearer tokens in local storage (XSS exposure).
**Revisit when:** Better Auth publishes a first-class multi-service session verifier, or API-hosted auth becomes an availability bottleneck.

## ADR-025 — counter_staff manage the trains they create

**Context:** ADR-017 gives `counter_staff` read-only booking access and reserves catalogue writes for admins. In practice the operators who run trains need to register and correct train records themselves, without gaining control of stations, routes, schedules, fares, refunds or user roles. The product owner asked for operator-owned train management.
**Decision:** `counter_staff` may create trains through `/api/v1/admin/trains`. Each train stores `createdBy` (the Better Auth user id) and a creator snapshot (`createdByName`, `createdByEmail`, `createdByRole`), all written server-side from the verified session. Operators may read, update and soft-disable only trains they created; a train outside their scope answers `404`. `admin` may manage every train, including legacy rows whose `createdBy` is null. Passengers have no access (`403` on the route). Trains are soft-disabled (`active:false`), never hard-deleted, and every mutation emits `train.create` / `train.update` / `train.delete`.
**Consequences:** ADR-017's "no catalogue writes for staff" is narrowed to trains only; all other catalogue and operations writes remain admin-only. Ownership becomes part of every train query and must be covered by the IDOR matrix. Creator data is duplicated into the domain collection, so a later name/email change does not rewrite history.
**Alternatives rejected:** Admin-only trains (blocks operators, the original problem); a separate operator role (role taxonomy is fixed at three for v1); client-provided creator fields (spoofable); hard delete (breaks audit and future trip references).
**Revisit when:** Trains need joint ownership or a transfer workflow, or operators need write access to other catalogue resources.

## ADR-026 — Train service summary before routes and schedules

**Context:** Operators adding a train need to record where it runs from, where it runs to and how long the journey takes. The confirmed data model puts stops and distances in `routes` and departure times in `schedules`, but neither module exists yet and the train form is the only catalogue screen operators can use today.
**Decision:** Store `fromStation`, `toStation` and `durationMinutes` on the train as a service summary. New trains require all three; the API validates station-name length, distinctness and a 1–2880 minute duration. The values are editable through the same train endpoint and are included in the audit snapshot. They are presentation data, not the booking source of truth: trips, fares and availability will continue to resolve from `routes` and `schedules` when those modules ship.
**Consequences:** The train record is temporarily denormalised. Legacy trains return `null` for these fields until edited, and the UI labels them "Not set". Search also matches station names. Before trips are generated, the summary must either be migrated into a route or kept as display-only metadata; the database doc and API contract say so explicitly.
**Alternatives rejected:** Blocking the train form until Stations/Routes ship (operators cannot register trains); free-text fields without validation (dirty data); linking a train to a route now (a train can serve several routes; the relationship belongs on the schedule).
**Revisit when:** Stations and Routes are implemented (Phase 2), at which point trips and fares must read the route, not this summary.

---

## ADR-027 — Interim public train search over the catalogue

**Context:** The Figma search results screen (`2 · Results — Desktop` `25:4`, `2 · Results — Mobile` `26:565`, plus the filters and edit-search sheets) assumes dated trips with fares, departure times and live seat counts. None of those exist: `stations`, `routes`, `schedules`, `trips` and `fares` are all still unimplemented, and the only searchable data is the train service summary added in ADR-026. The product still needs a working, honest search screen so the landing search bar and navigation lead somewhere real.
**Decision:** Ship a provisional, unauthenticated search over the train catalogue:
- `GET /api/v1/trains/search` returns active trains whose `fromStation`, `toStation` and `durationMinutes` are all set. `from`/`to` are optional, case-insensitive exact matches (escaped, anchored); the same station twice is a `400`. Sort is `duration` (default) or `code`. The payload is capped at 50 rows and exposes only `id`, `code`, `name`, `fromStation`, `toStation`, `durationMinutes` — no creator, audit fields or inactive rows.
- `GET /api/v1/trains/stations` returns the station names and train counts derived from the same rows, for the datalist and empty-state suggestions.
- The `/search` page reuses the Figma layout (nav, search bar, ticket cards with perforation/notches, desktop filter panel, mobile summary + edit/filter/sort sheets) but replaces fare, class, departure and seat facets with duration bands. Cards say "Booking opens soon" instead of offering a fake seat picker. Sorting and filtering are also written to the URL so a result is shareable.
- Guests may search; the API has no auth guard and the screen never calls `/api/v1/me`. Booking CTAs remain absent until trips exist.
**Consequences:** Search works today against real data, and the UI never states a fare, departure time or seat count it cannot verify (AGENTS.md invariants 3 and 4). The endpoint is explicitly interim: when trips and fares ship, `/search` moves to the documented dated search and these two routes are removed or demoted, with an API contract change in the same PR. Search traffic is public and cacheable (`s-maxage=30` for results, `300` for stations); no PII is involved. Rate limiting still waits on `G-01`; until then the query is bounded (escaped anchored match, `limit 50`, no `$where`) and the station facet runs over active rows only.
**Alternatives rejected:** Building stations/routes/schedules/trips/fares first (blocks the screen for several phases); faking fares and seats in the UI (misleads passengers, breaks the no-invented-requirements rule); returning the admin DTO minus `createdBy` (still leaks audit timestamps and requires per-field maintenance); requiring sign-in (UC-01 makes search guest-accessible).
**Revisit when:** `GET /trips` dated search is implemented (Phase 2), or the catalogue grows past 50 matches for a single query.

---

## ADR-028 — Provisional trips, derived seat inventory and the passenger booking flow

**Context:** The Figma booking flow (`3 · Seat selection`, `4 · Passenger details`, `5 · Review`, `6 · Confirmation`) needs a dated trip, three travel classes with fares, a seat map and a booking write. Only `trains` (with the ADR-026 service summary) exists: `stations`, `routes`, `schedules`, `coaches`, `seats`, `coachclasses` and `fares` are unimplemented, and online payment is deliberately deferred. The product still needs the whole passenger journey except payment, without inventing a fare the server cannot compute or a seat it cannot guarantee.

**Decision:** Ship provisional trips and seat inventory derived from the train summary, plus the first real booking write:

- **Trip:** `GET /api/v1/trips?trainId=&serviceDate=` opens the trip lazily (unique `uniq_train_service` on `{trainId, serviceDate}`), guest-readable, for an active train whose `fromStation`, `toStation` and `durationMinutes` are set. `serviceDate` is `YYYY-MM-DD` in `Asia/Dhaka`, bounded to today … today+30 (provisional `D6`). Departure is fixed at 08:00 Asia/Dhaka, arrival is departure + `durationMinutes`, booking closes 30 minutes before departure. The trip snapshots train code/name, stations and duration so a later train edit cannot rewrite a sold journey.
- **Seat inventory:** `trip.layout.ts` defines `AC_CHAIR` (1 coach, 10×4 rows/columns), `SNIGDHA` (2 coaches, 10×4) and `SHOVAN` (2 coaches, 12×4). Coach codes are `A1`, `S1`/`S2`, `SH1`/`SH2`; seat labels are `row + letter`. A seat id is the first 24 hex characters of `sha256("{tripId}:{classCode}:{coachCode}:{label}")`, so ids are stable across reads and valid ObjectIds on the wire. Fare per seat is `max(1000, round(durationMinutes × ratePerMinutePoisha / 100) × 100)` (rates 320/225/100) — always integer poisha, always at or above the gateway minimum. The layout is recomputed on every read and on booking creation, so the map and the reservation cannot disagree.
- **Reads:** `GET /api/v1/trips/:tripId` and `GET /api/v1/trips/:tripId/seat-map?classCode=` are public and carry no passenger data. Seat status comes from the active `bookingseats` rows: `AVAILABLE`, `RESERVED` (pending booking, with `paymentExpiresAt`) or `BOOKED` (confirmed).
- **Write:** `POST /api/v1/bookings` (session + Origin check) requires `Idempotency-Key`. One transaction inserts the booking and one `active:true` `bookingseats` row per seat; the partial unique index `bookingseats {tripId, seatId} where active:true` remains the only double-booking guarantee, with a pre-check that only turns a race into a clean `409 SEAT_UNAVAILABLE`. Rules: 1–6 seats, distinct seat ids, a single class, server-computed total, `expectedTotalPoisha` mismatch → `409 STATE_CONFLICT` reason `PRICE_MISMATCH`, more than 3 unpaid bookings → `409` reason `UNPAID_BOOKING_LIMIT`, trips inside the 30-minute cutoff → `409` reason `TRIP_NOT_BOOKABLE`. `expiresAt = min(now + 10 min, departure − 30 min)`. The same key with the same fingerprint replays `200` with `Idempotency-Replayed: true`; a different payload under that key is `422 IDEMPOTENCY_MISMATCH`. A PNR is 10 characters from an unambiguous alphabet and is retried up to 3 times on collision.
- **Expiry and cancellation:** expiry is lazy. Every trip, seat-map and booking read releases expired `PENDING_PAYMENT` bookings (booking row plus its seat rows) before answering; no sweeper job exists yet. Cancelling is allowed only while `PENDING_PAYMENT`, runs as a conditional update plus seat release in one transaction, and answers `409 STATE_CONFLICT` otherwise. A passenger owns only their own bookings; `counter_staff` and `admin` may read any booking; a foreign id answers `404`.
- **Payment:** not implemented. There is no `POST /bookings/:id/payments`, no gateway call and no `CONFIRMED` transition yet, so a booking stays `PENDING_PAYMENT` until the passenger cancels or the window lapses. The client says so explicitly instead of implying a charge.
- **Client:** `/trains/[id]` (date, class, seat map) → `/bookings/new` (passengers and contact, signed in) → `/bookings/new/review` (confirm) → `/bookings/[id]` (PNR, hold countdown, cancel); `/bookings` lists and filters the caller's bookings. The draft lives in `sessionStorage` and is not a reservation; the create call re-prices and re-checks everything. One idempotency key is reused per draft fingerprint so a retry after a dropped response cannot create a second booking.

**Consequences:** The passenger journey works end to end against real data, and no invariant is weakened: money is still server-computed integer poisha, the partial unique index still decides who gets a seat, and state never moves backwards. The cost is provisional data that must be replaced: when `coaches`/`seats`/`fares`/`schedules` ship, real seat documents must be seeded with these same ids (or existing bookings lose their map) and the table in `trip.layout.ts` deleted. The 30-day horizon is a provisional reading of `D6`. `ACTIVE_SEAT_LIMIT` from `API_SPECIFICATION.md §3.2` is not enforced yet; only the unpaid-booking limit is. Lazily releasing seats means an untouched trip can show a stale count until someone reads it, which is acceptable while no payment exists.

**Alternatives rejected:** Faking fares or seat counts in the UI (breaks invariants 3 and 4 and misleads passengers); a pre-checkout hold collection (ADR-020 rejects holds); client-supplied totals (invariant 3); a trip-generation job before schedules exist (nothing to generate from); blocking booking until the whole catalogue ships (loses the deliverable the product asked for).

**Revisit when:** `stations`/`routes`/`schedules`/`coaches`/`seats`/`fares` land (Phase 2), payment and confirmation land (Phase 3), or `D6` closes at 60 days.

---

## Assumption register

| ID | Assumption | ADR | Revisit trigger |
| --- | --- | --- | --- |
| A1 | Single operator | 017 | Multi-operator requirement |
| A2 | Whole-journey booking | 012 | Segment utilisation need |
| A3 | Static coach composition | 004 | Dynamic composition |
| A4 | SSLCommerz in BDT | 008 | Gateway change |
| A5 | Settlement out of scope | 009 | Reconciliation requirement |
| A6 | Resend available for transactional email; sender domain verifiable | 018 | Provider outage or deliverability failure |
| A7 | Manual refunds | 013 | Refund volume/IP allowlist |
| A8 | Fixed fares | — | Dynamic pricing |
| A9 | Staff authenticate via Better Auth | 024 | Separate staff IdP |
| A10 | Single region | 016 | 99.9% target |
| A11 | Email verification not required to book | 024 | Fraud/contactability issues |
| A12 | No pre-checkout seat hold; reservation starts at booking creation | 020 | Selection loss harms conversion |
| A13 | MongoDB selected on team familiarity | 021 | Integrity incident or reporting need |
| A14 | Trip horizon is 30 days and departure is provisionally 08:00 Asia/Dhaka until schedules ship | 028 | `D6` closes at 60 days, or schedules provide real times |
| A15 | Seat inventory and fares are derived from the trip layout, not catalogue documents | 028 | `coaches`/`seats`/`fares` collections ship |

## Open decisions (must close before the related phase)

| ID | Decision | Needed by |
| --- | --- | --- |
| D1 | Resend sender domain, plan and data region (provider fixed: Resend) | Phase 1 |
| D2 | ~~Admin MFA vs IP allowlist~~ — **closed 2026-12-10:** TOTP for admin | Phase 1 |
| D3 | Refund fee policy (who absorbs the gateway fee) | Phase 4 |
| D4 | ~~Whether staff accounts need MFA in v1~~ — **closed 2026-12-10:** recommended, not enforced | Phase 1 |
| D5 | ~~Final parent domain and cookie prefix~~ — **closed 2026-12-10:** placeholder `example.com`, `app.`/`api.`, `__Secure-` | Phase 0 |
| D6 | Trip horizon (30 vs 60 days) | Phase 2 |
| D7 | Retention/legal review of ID numbers | Phase 6 |

**D1 note:** the provider half was closed on 2026-12-08 — **Resend** is confirmed. Only the sender domain, plan and data-region details remain open.

**D5 note:** `example.com` is a deliberate placeholder. Swap it for the registered domain in one edit before the first staging deploy; nothing else in the design depends on the literal string.

### Decisions added by the two-repository reconciliation

These IDs are deliberately non-numeric (`OD-`) so the existing `D1`–`D7` numbering is not disturbed. They must close before Sprint 1 starts.

| ID | Decision | Needed by | Default if not closed |
| --- | --- | --- | --- |
| OD-1 | ~~Contract distribution~~ — **closed 2026-12-08:** versioned private package (see below) | T-0103, client build | — |
| OD-2 | Better Auth user ID representation (`ObjectId` vs hex string) in domain records | T-0204, all ownership checks | Follow the installed adapter, convert once at the boundary |
| OD-3 | ~~Auth index ownership in production~~ — **closed 2026-12-10:** explicit migration step (see below) | T-0105, first deploy | — |
| OD-4 | Next session-check endpoint (`/api/v1/me` vs `/api/auth/get-session`) | T-0206 | `/api/v1/me` (one hop, includes role) |
| OD-5 | ~~Staging/preview domain strategy~~ — **closed 2026-12-10:** previews + bearer fallback (see below) | T-0109, T-0205 | — |
| OD-6 | Role of the `railway-express-tickets` documentation repository | Repo creation | Keep as planning/docs authority; both app repos link to it |
| OD-7 | ~~Effort re-baseline for the two-repo split~~ — **closed 2026-12-10:** +1.0 pd, total 49.0 pd | Sprint 1 approval | — |

#### OD-1 — closed: versioned private contract package

**Decision (2026-12-08):** The server repository publishes a versioned private package named `@railway-express/contracts`. The client pins an exact version.

- **Contents:** Zod request/response schemas, inferred TypeScript types, the `AppError` code enum, money helpers, cursor-pagination helpers. No Mongoose types, no server-only logic, no secrets.
- **Trigger:** a release tag in `railway-express-tickets-server`; CI builds the package and the generated `openapi.json` from the same commit and publishes both.
- **Versioning:** independent semver, not tied to `/api/v1`. Adding optional fields is a minor bump; removing or renaming a field is a major bump and requires a server-first rollout with a deprecation window.
- **Consumption:** the client pins the exact version and lets Renovate propose upgrades. A major mismatch fails client CI.
- **Fallback:** if a private registry is unavailable, publish `openapi.json` only and generate client types with `openapi-typescript`; record the switch as an amendment, not a silent deviation.
- **Source of truth:** the server `contracts/` source wins over `API_SPECIFICATION.md`; disagreements are fixed in the same PR.

This closes `OD-1`. `T-0103` implements it.

#### OD-3 — closed: auth indexes are owned by an explicit migration

**Decision (2026-12-10):** Better Auth's collections are indexed by versioned migration scripts in `railway-express-tickets-server/migrations/`, alongside the domain indexes. The adapter's automatic creation is treated as a development convenience only.

- `/health/ready` asserts that `session` has its expected indexes before the instance reports ready.
- Production keeps `autoIndex: false` for Mongoose models; the migration is the single index owner.
- A missing index is a deploy failure, not a slow query discovered later.
- `T-0105` and the deploy runbook implement and verify this.

#### OD-5 — closed: previews use the bearer fallback

**Decision (2026-12-10):** Client preview on Vercel, API preview on a separate container host. Because those hosts do not share a registrable domain, preview authentication uses Better Auth's official `bearer()` plugin, enabled only when `PREVIEW_AUTH_MODE=bearer`.

- Production never enables `bearer()`; a boot assertion rejects that combination.
- Preview auth is a convenience for review, **not** proof of the production cookie flow.
- The parent-domain cookie is proven by a signed go-live gate in `T-1101` on the real domain (`__Secure-`, `HttpOnly`, `Secure`, `SameSite=Lax`).
- Residual risk R-05 stays open until that gate passes; the mitigation is recorded rather than removed.

#### OD-7 — closed: +1.0 pd

**Decision (2026-12-10):** The plan total moves from 48.0 pd to **49.0 pd**: `T-0102` 0.75 → 1.25 pd (two scaffolds) and `T-0108` 0.5 → 1.0 pd (two pipelines, contract publication). Phase 0 becomes 6 pd and Sprint 1 becomes 6.0 pd. The +1.5 pd option was not needed because previews no longer require custom staging subdomains (`OD-5`).

#### D2 / D4 / D5 — closed

- **D2:** TOTP (`twoFactor()`) for `admin` accounts. An IP allowlist is defence in depth, not the primary control.
- **D4:** TOTP is recommended for `counter_staff` but not enforced in v1; staff accounts remain admin-provisioned and rate-limited.
- **D5:** parent domain `example.com` (placeholder), hosts `app.` and `api.`, cookie prefix `__Secure-` in production. Local development stays host-only on `localhost` without `Secure`.

#### OD note — remaining open decisions

Still open: `D1` (Resend sender domain — needs the real domain), `D3` (refund fee), `D6` (trip horizon), `D7` (ID retention), `G-01` (shared rate-limit store), plus `OD-2` (auth user ID type, confirmed empirically once the adapter is installed) and `OD-4`/`OD-6` (recorded defaults, confirmed at Sprint 1 planning). Sprint 1 no longer waits on `D5`, `OD-1`, `OD-3`, `OD-5` or `OD-7`.
