# Engineering Decisions (ADR log) — Railway Express

**Status:** Draft for approval · **Version:** 1.0 · **Date:** 2026-12-08
**Format:** Context → Decision → Consequences → Alternatives. "Revisit when" defines the trigger to reopen an ADR.

Decisions marked **[assumption]** depend on an unconfirmed product input (see `PRD.md` §10).

---

## ADR-001 — Monorepo with npm workspaces

**Context:** Two deployables (Next web, Express API) share request schemas, error codes, money helpers and the auth factory. Separate repos caused drift in the team's previous project.
**Decision:** One repository, npm workspaces: `apps/web`, `apps/api`, `packages/contracts`, `packages/auth-config`. One lockfile, one CI.
**Consequences:** Atomic contract changes; a shared TypeScript base config; slightly larger CI. No Nx/Turborepo (no build graph need). Deploys remain independent per app.
**Alternatives rejected:** Two repos (drift), Nx (overhead), single Next app with API routes (violates the required Express backend).
**Revisit when:** Build times exceed ~10 min or a third deployable appears.

## ADR-002 — Better Auth lives in Next; the API verifies with the same config factory

**Context:** Better Auth 1.7's official Next integration mounts `/api/auth/*` and manages sessions in MongoDB. The Express API still needs to authorize every request. The Mongo adapter is native-driver only (Mongoose unsupported), and the docs' documented cross-origin options are cross-subdomain cookies, `trustedOrigins`, and the bearer plugin.
**Decision:** Next mounts Better Auth and issues parent-domain cookies. `packages/auth-config` exports one `createAuth()` used by both apps; the API builds its own instance solely for `auth.api.getSession({ headers })`. A CI contract test signs in on the web origin and replays the cookie against the API.
**Consequences:** Single issuer, first-party cookies, no token minting. Two instances must never drift — enforced by the shared package and the contract test. The API needs `BETTER_AUTH_SECRET` and DB access.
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

## ADR-014 — Zod contracts + generated OpenAPI

**Context:** Two apps and two languages of truth (docs vs code) drift.
**Decision:** `packages/contracts` defines Zod schemas; types are inferred; OpenAPI 3.1 is generated in CI and diffed. Docs examples are tested.
**Consequences:** Single source for runtime validation and types; small generation step; schema changes are visible in review.
**Alternatives rejected:** Hand-written OpenAPI (drifts), io-ts (less ergonomic), no runtime validation (unsafe).
**Revisit when:** A non-TypeScript client needs code generation (OpenAPI is already there).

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
**Decision:** Write an `emailoutbox` row in the confirmation transaction; a job sends with retries and backoff. Failures are visible, not fatal.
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
- **Better Auth:** accepted (ADR-002); Mongo adapter is native-driver only; sessions verified in the API via the shared factory; admin plugin for roles.
- **shadcn/ui:** accepted; components are vendored source, so upgrades are manual and must be reviewed, not blind-copied.
- **Vercel (web):** accepted for the Next tier; it is not used for the Express API or long-running jobs. Cold starts and function duration are irrelevant because jobs run in the API process (ADR-011).
- **Separate deployments:** accepted; the API has its own host, CORS allowlist, and health checks; the only shared surface is `packages/contracts` and the auth secret.
**Consequences:** Each tier scales and fails independently; the cost is two deploy pipelines and a shared-domain cookie requirement (D5).
**Alternatives rejected:** Single monolith on one host (simpler deploys, couples scaling and failure domains); all-Vercel including the API (Express long-running jobs and Mongo connections fit poorly).
**Revisit when:** Operational overhead of two pipelines outweighs the isolation benefit, or either tier's platform limits are hit.

---

## Assumption register

| ID | Assumption | ADR | Revisit trigger |
| --- | --- | --- | --- |
| A1 | Single operator | 017 | Multi-operator requirement |
| A2 | Whole-journey booking | 012 | Segment utilisation need |
| A3 | Static coach composition | 004 | Dynamic composition |
| A4 | SSLCommerz in BDT | 008 | Gateway change |
| A5 | Settlement out of scope | 009 | Reconciliation requirement |
| A6 | Email provider available | 018 | Provider selection |
| A7 | Manual refunds | 013 | Refund volume/IP allowlist |
| A8 | Fixed fares | — | Dynamic pricing |
| A9 | Staff authenticate via Better Auth | 002 | Separate staff IdP |
| A10 | Single region | 016 | 99.9% target |
| A11 | Email verification not required to book | 002 | Fraud/contactability issues |
| A12 | No pre-checkout seat hold; reservation starts at booking creation | 020 | Selection loss harms conversion |
| A13 | MongoDB selected on team familiarity | 021 | Integrity incident or reporting need |

## Open decisions (must close before the related phase)

| ID | Decision | Needed by |
| --- | --- | --- |
| D1 | Email provider and sender domain | Phase 1 |
| D2 | Admin MFA vs IP allowlist | Phase 1 |
| D3 | Refund fee policy (who absorbs the gateway fee) | Phase 4 |
| D4 | Whether staff accounts need MFA in v1 | Phase 1 |
| D5 | Final parent domain and cookie prefix | Phase 0 |
| D6 | Trip horizon (30 vs 60 days) | Phase 2 |
| D7 | Retention/legal review of ID numbers | Phase 6 |
