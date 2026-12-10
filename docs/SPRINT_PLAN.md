# Sprint Plan — Railway Express

**Status:** Draft for approval · **Version:** 1.1 (decisions closed, 49 pd) · **Date:** 2026-12-10
**Derived from:** `IMPLEMENTATION_ROADMAP.md`, `EPICS_AND_TASKS.md`, `DEPENDENCY_MAP.md`
**Planning horizon:** 10 one-week sprints, aligned to the roadmap's indicative 9–10 week shape. **No calendar dates are committed here.**

---

## 1. Purpose and rules

This plan turns the 68 tasks in `EPICS_AND_TASKS.md` into incremental, demoable sprints. It does not add scope and does not change any requirement or decision.

Rules:

1. **Foundations before dependants.** Each sprint starts only when its prerequisites in `DEPENDENCY_MAP.md` are Done or explicitly waived by the lead.
2. **Every sprint ends with a demonstrable slice**, not just merged code. The demo is part of the sprint review.
3. **No sprint is loaded above ~80% of nominal capacity.** The remaining capacity absorbs review, defect fixing, external waits and the roadmap's stated contingency.
4. **Scope can move between sprints; the sequence of dependencies cannot.** If a task slips, move the dependant task — do not start it early.
5. **A sprint cannot close with a failing gate.** `lint`, `typecheck`, `test` and `build` must be green, and the sprint's named tests must pass.
6. **Open decisions block the sprint that needs them**, not the whole project. See §5.

---

## 2. Planning assumptions

| ID | Assumption | Source / note |
| --- | --- | --- |
| SA-1 | **Team:** 2 full-stack engineers + 1 part-time reviewer. | `IMPLEMENTATION_ROADMAP.md` |
| SA-2 | **Capacity:** ~10 person-days per one-week sprint (2 × 5), with ~20–40% reserved for review/defects/contingency. | Derived; adjustable |
| SA-3 | **Sprint length:** 1 week. It matches the roadmap's weekly milestones; a 2-week cadence can merge pairs of sprints without changing order. | Planning choice |
| SA-4 | **Effort source:** task estimates are person-days and sum to the roadmap's 49 pd (`OD-7`). | `EPICS_AND_TASKS.md` §1.2 |
| SA-5 | **Environment:** preview deploys, Atlas dev cluster and SSLCommerz sandbox available from Sprint 1–2. | `IMPLEMENTATION_ROADMAP.md` Phase 0–1 |
| SA-6 | **No fixed dates or team velocity are assumed.** Week numbers are relative and mirror the roadmap, not a commitment. | This plan |
| SA-7 | **One operator, whole-journey booking, manual refunds, no pre-checkout hold.** | `PRD.md` §10, `ADR-013`, `ADR-020` |

---

## 3. Sprint overview

| Sprint | Relative week | Goal | Phase | Tasks | Effort | Milestone |
| --- | --- | --- | --- | --- | --- | --- |
| S1 | W1 | A repo that builds, tests and deploys an empty shell | 0 | T-0101…T-0109 | 6.0 pd | M0 |
| S2 | W2 | Sign-up/in/out with server-side roles, one shared session | 1 | T-0201…T-0209 | 5.0 pd | M0/M1 |
| S3 | W3 | An admin can publish a route with fares; a guest can find trips | 2 | T-0301…T-0305, T-0401…T-0403 | 8.0 pd | M1 |
| S4 | W4 | Live seat map and race-free booking creation | 3 | T-0501…T-0507 | 6.0 pd | M2 |
| S5 | W5 | Gateway adapter, payment initiation and validated callbacks | 4 | T-0602…T-0605 | 4.5 pd | — |
| S6 | W6 | Checkout, jobs, booking UI and a confirmed sandbox payment | 4 | T-0601, T-0606…T-0608 | 3.5 pd | M3 |
| S7 | W7 | Signed e-ticket, PDF/QR and a public verifier | 5 | T-0701…T-0704 | 3.5 pd | — |
| S8 | W8 | Cancellation, manual refunds, trip cancellation and email | 5 | T-0801…T-0805, T-0901…T-0903 | 3.5 pd | M4 |
| S9 | W9 | Production-grade security, observability and accessibility | 6 | T-1001…T-1009 | 5.0 pd | M5 |
| S10 | W10 | Production infrastructure, UAT and go-live | 7 | T-1101…T-1106 | 4.0 pd | M6 |
| **Total** | | | | **68 tasks** | **49.0 pd** | |

> **Why S5/S6 and S7/S8 are lighter:** payments and ticketing carry external uncertainty (gateway sandbox quirks, callback tunnels, key handling). The spare capacity is deliberate contingency, consistent with the roadmap's "~2× raw effort" calendar note.

### 3.1 Milestone check

| Milestone | End of | Sprint exit | Matches roadmap? |
| --- | --- | --- | --- |
| M0 Shell deployed | W1 | S1: shell + health checks. Auth pages arrive in S2 (G-12). | Yes, with the M0 wording caveat |
| M1 Searchable catalogue | W3 | S3: seeded trips found by guests. | Yes |
| M2 Race-free seat reservation | W4 | S4: live map + 50-way race proof. | Yes |
| M3 Sandbox payment confirmed | W6 | S6: end-to-end purchase. | Yes |
| M4 Ticketing + refunds | W8 | S8: PDF, verifier, cancellation, refunds, email. | Yes |
| M5 Production ready | W9 | S9: hardening sign-off. | Yes |
| M6 Live | W10 | S10: first real booking. | Yes |

---

## 4. Detailed sprints

### Sprint 1 — Foundations shell

- **Duration:** 1 week (relative week 1).
- **Goal:** Two independent repositories that build, test and deploy empty shells, with a versioned contract and the server auth foundation in place.
- **Roadmap phase:** 0 · **Milestone:** M0.
- **Selected tasks:** T-0101, T-0102, T-0103, T-0104, T-0105, T-0106, T-0107, T-0108, T-0109. **Effort:** 6.0 pd.

**Expected deliverables**

- `railway-express-tickets-client` and `railway-express-tickets-server` as independent repositories (no workspaces, no shared lockfile).
- Server-owned contract source, published artefact and generated OpenAPI (`OD-1`).
- One Better Auth instance in the API with the native Mongo adapter (not yet mounted).
- API shell with health checks, env validation, error envelope, structured logging and the correct mount order.
- Client shell with typed API clients, the Better Auth React client and a 360 px-safe landing page.
- Docker Compose Mongo replica set in the server repo; `.env.example` in both repos.
- CI in both repos with lint/typecheck/test/build, secret scan, dependency audit and contract publication.
- Atlas dev cluster, a Vercel client preview and an API preview; preview auth in the documented bearer mode (the production cookie gate is `T-1101`).

**Prerequisites and dependencies**

- Decision `D5` (parent domain + cookie prefix) closed: `example.com` placeholder, `app.`/`api.`, `__Secure-` prefix.
- `OD-1` (private contract package), `OD-3` (auth indexes), `OD-5` (previews) and `OD-7` (effort) are closed; `OD-2` and `OD-4` are confirmed at Sprint 1 planning.
- Accounts available: Atlas, Vercel/API host, container registry, private package registry.
- No code dependency on earlier sprints.

**Acceptance criteria (sprint demo)**

- Fresh clone of each repo → documented commands → apps running; `GET /health/ready` returns 200 on the API.
- `npm run lint && npm run typecheck && npm run test && npm run build` passes in **both** repositories, locally and in CI.
- The client installs/consumes the published contract version and the OpenAPI diff is clean.
- A deliberate bad env value fails API boot with a clear message and no secret in the output.
- A sample PR in each repo is blocked when a test fails; branch protection is on.

**Testing requirements**

- Contract unit tests for error-enum parity and money conversion in the server repo.
- API integration tests for health, 404 envelope, mapped `AppError` and the auth-mount-before-body-parser ordering.
- Contract consumer smoke test in the client repo.
- CI pipelines themselves are the test for T-0108; preview health checks cover T-0109.

**Completion criteria**

- All nine tasks meet their acceptance criteria.
- No business logic exists yet; no endpoint beyond health/version/`/me` placeholder.
- EP-01 Definition of Done is met.

**Risks / notes**

- The roadmap's M0 description mentions auth pages; auth pages are Sprint 2 (G-12). Demo the shell and health checks, and record the wording difference.
- Two repositories double the pipeline and environment setup; `OD-7` added +1.0 pd (T-0102 +0.5, T-0108 +0.5), so Sprint 1 is 6.0 pd.
- Previews cannot share a parent-domain cookie, so preview auth uses bearer mode. That is a convenience path, not proof of the production cookie flow; `T-1101` owns the go-live gate.

---

### Sprint 2 — Identity and access

- **Duration:** 1 week (relative week 2).
- **Goal:** A passenger can register/sign in through the API; an admin can provision staff; the client and API enforce roles independently.
- **Roadmap phase:** 1 · **Milestone:** M0/M1.
- **Selected tasks:** T-0201, T-0202, T-0203, T-0204, T-0205, T-0206, T-0207, T-0208, T-0209. **Effort:** 5.0 pd.

**Expected deliverables**

- Better Auth mounted in Express with `toNodeHandler` before the body parser; native Mongo adapter.
- Custom roles (`passenger`, `counter_staff`, `admin`) with no client-settable role.
- API-issued parent-domain cookie, `trustedOrigins`, credentialed CORS covering `/api/auth/*`.
- API auth middleware, `requireRole`, CSRF checks and shared rate limiting.
- Cookie-attribute contract test (server) plus a browser sign-in E2E from the client origin (client).
- Auth pages, `/me`, API-backed session helpers and same-origin redirect handling.
- Admin staff provisioning + `auth.role.change` audit.
- Resend verification and password reset.
- IDOR/role matrix harness scaffold.

**Prerequisites and dependencies**

- Sprint 1 complete (auth foundation, both shells, CI, preview environments, contract artefact).
- Decisions `D5` (done), `D1` (Resend sender domain), `D2`/`D4` (admin/staff MFA or allowlist), `OD-2`/`OD-4` closed.
- Resend sandbox/sender credentials available.

**Acceptance criteria (sprint demo)**

- Sign up as a passenger, sign out, sign in, and see `/me` with role `passenger`.
- A sign-up payload with `role: "admin"` does not create an admin.
- An admin creates a staff user; the staff user signs in and is blocked from admin-only routes.
- A banned user's live cookie returns 401 on the next request.
- The cookie contract test is green in both pipelines.

**Testing requirements**

- Auth E2E: sign-up → verify → sign-in → reset.
- Server cookie-attribute assertions; client browser sign-in from the web origin; deliberate config drift fails once.
- IDOR matrix scaffold covers at least `/me` and one admin route.
- CSRF/origin rejection and a 429 rate-limit response.

**Completion criteria**

- EP-02 Definition of Done is met.
- Every protected route registers its auth metadata in the matrix.
- No public staff/admin sign-up exists.

**Risks / notes**

- Previews cannot share a parent-domain cookie and use bearer mode, so they do not exercise the production cookie path. Keep the two modes separate and prove the parent-domain cookie at the `T-1101` gate; never disable SameSite or CSRF to make a preview work.
- The client's protected pages depend on API availability; fail closed and test the API-down path.

---

### Sprint 3 — Catalogue and search

- **Duration:** 1 week (relative week 3).
- **Goal:** An admin publishes a route with complete fares; a guest finds and opens dated trips.
- **Roadmap phase:** 2 · **Milestone:** M1.
- **Selected tasks:** T-0301, T-0302, T-0303, T-0304, T-0305, T-0401, T-0402, T-0403. **Effort:** 8.0 pd.

**Expected deliverables**

- Catalogue models/indexes/migrations, including `bookingseats` + the partial unique index (G-03).
- Admin CRUD for stations, routes/stops, classes, trains, coaches/seats and fares, all audited.
- Seat generation idempotency and the missing-fare publish guard.
- Schedule CRUD and idempotent trip generation (endpoint + daily job + lease).
- Public `/stations`, `/trips`, `/trips/:id` with derived `seatsAvailable` and cache headers.
- Admin catalogue UI and guest search/trip-detail UI.
- Seed script for Dhaka–Chattogram plus two routes.

**Prerequisites and dependencies**

- Sprint 2 complete (roles, audit plumbing, CSRF).
- Decision `D6` (30 vs 60-day horizon) closed; until then use 30 for search and a configurable generation limit.
- No dependency on payments or booking creation.

**Acceptance criteria (sprint demo)**

- Admin creates station → route with ordered stops → coach/seats → fares → schedule, then generates trips.
- Running generation twice for the same schedule/date creates zero duplicates (`AC-45`).
- A guest searches a seeded route/date, sees fares and availability, and opens the trip detail.
- A route with a missing fare cannot publish/generate; the error names the missing row.
- Deleting a referenced station returns `409` and soft-disables instead.

**Testing requirements**

- Integration: route validation, seat generation idempotency, fare guard, trip generation idempotency.
- Contract tests parse every documented example in the API spec.
- Playwright flow 1 (search → detail) and flow 7 (partial: catalogue → search).
- Cache-header assertions; no PII in public responses.

**Completion criteria**

- EP-03 and EP-04 Definitions of Done are met.
- The `bookingseats` partial unique index exists in dev, CI and staging (verified by `getIndexes`).
- Search availability is derived from the database, not a counter.

**Risks / notes**

- This is the heaviest sprint (8 pd). Parallelize admin backend (T-0302/T-0303) with the search UI (T-0403) after T-0401 lands, as the roadmap suggests. If it slips, move T-0305 (admin UI polish) to Sprint 4 — never move T-0301 or T-0304.

---

### Sprint 4 — Seat map and reservation

- **Duration:** 1 week (relative week 4).
- **Goal:** A live, accessible seat map and a booking endpoint that cannot double-sell.
- **Roadmap phase:** 3 · **Milestone:** M2.
- **Selected tasks:** T-0501, T-0502, T-0503, T-0504, T-0505, T-0506, T-0507. **Effort:** 6.0 pd.

**Expected deliverables**

- Seat map endpoint with derived `AVAILABLE`/`RESERVED`/`BOOKED` and `paymentExpiresAt`.
- Accessible seat grid with 15 s polling, keyboard navigation and ARIA announcements.
- Booking/BookingSeat repository, snapshots and PNR generator.
- Transactional `POST /bookings` with idempotency, fare recomputation and per-user limits.
- Checkout auth gate with selection preservation.
- Payment-window countdown and expiry states.
- Concurrency proof: I-01..I-08 plus k6 seat rush.

**Prerequisites and dependencies**

- Sprint 3 complete (catalogue, trips, fares, seat model, index).
- Decision `D6` does not affect this sprint.
- CI Mongo replica set available (Sprint 1).

**Acceptance criteria (sprint demo)**

- Two browsers select the same seat; the first booking succeeds, the second receives `409 SEAT_UNAVAILABLE` and is never charged.
- 50 parallel attempts on one seat yield exactly 1 success and 49 clean `409`s (`AC-10`).
- A forced failure after the booking insert leaves no booking, no seat rows and no PNR (`AC-14`).
- A pending booking shows as `RESERVED` on the map; confirming shows `BOOKED`; releasing shows `AVAILABLE`.
- Keyboard-only seat selection works and the map is usable at 360 px.

**Testing requirements**

- Integration I-01..I-08 with database-state assertions, no retries.
- k6 seat-rush scenario (200 VUs, 50/s, 20 seats); zero double bookings.
- axe on the seat map; manual keyboard pass.
- Idempotent replay test with the same `Idempotency-Key`.

**Completion criteria**

- EP-05 Definition of Done is met.
- The only protection for the invariant is the partial unique index + transaction; no counter exists.
- Booking creation is covered by integration tests in CI.

**Risks / notes**

- Do not start checkout/payment work in this sprint. The reservation invariant must be proven before money is involved.

---

### Sprint 5 — Payment core

- **Duration:** 1 week (relative week 5).
- **Goal:** A server-initiated SSLCommerz session and a callback handler that confirms only after validation.
- **Roadmap phase:** 4 (part 1) · **Milestone:** — (M3 is Sprint 6).
- **Selected tasks:** T-0602, T-0603, T-0604, T-0605. **Effort:** 4.5 pd.

**Expected deliverables**

- Typed SSLCommerz adapter: init, `val_id` validation, query by `tranId`, status mapping, fixtures.
- `POST /bookings/:id/payments` with attempt reuse and persist-before-call.
- One callback/IPN handler with signature check, mandatory validation and exact amount/currency/tranId/store checks.
- Idempotent confirmation transaction (payment → booking), with the ticket-issuance seam left for Sprint 7.
- Payment state machine with `PAYMENT_EXCEPTION` for late/duplicate/risky captures.

**Prerequisites and dependencies**

- Sprint 4 complete (`POST /bookings`, payment window).
- SSLCommerz sandbox store ID/password available (A4).
- Public tunnel or staging URL for callbacks/IPN.
- `ADR-008` and `ADR-009` accepted.

**Acceptance criteria (sprint demo)**

- A sandbox payment session is created server-side; the browser only follows `gatewayUrl`.
- A forged callback without a valid `val_id` does not confirm (`AC-20`).
- A duplicate valid IPN produces no second confirmation (`AC-22`).
- An amount mismatch or bad signature is rejected; a reconciliation timeout leaves the booking pending, never confirmed.
- A payment success after expiry produces `PAYMENT_EXCEPTION`, not `CONFIRMED`.

**Testing requirements**

- Adapter fixture tests for every gateway status; exact poisha parsing (no 1-BDT tolerance).
- Integration: I-21..I-25 and I-27, I-28.
- Secret-redaction test: store password never appears in logs or responses.
- Callback form size limit and unknown `tran_id` → 200.

**Completion criteria**

- Payment core tasks meet their acceptance criteria.
- No path confirms a booking from redirect parameters alone.
- The confirmation path is idempotent under concurrent duplicate delivery.

**Risks / notes**

- Gateway sandbox quirks are the top roadmap risk. Keep a spike branch and fixtures; do not build retries that change the `tranId`.
- T-0601/T-0606/T-0607/T-0608 deliberately move to Sprint 6 to leave contingency here.

---

### Sprint 6 — Checkout, jobs and sandbox proof

- **Duration:** 1 week (relative week 6).
- **Goal:** A complete sandbox purchase from checkout form to confirmed booking, with expiry and reconciliation jobs running.
- **Roadmap phase:** 4 (part 2) · **Milestone:** M3.
- **Selected tasks:** T-0601, T-0606, T-0607, T-0608. **Effort:** 3.5 pd.

**Expected deliverables**

- Passenger/contact form, fare summary and 409 recovery.
- Expiry sweeper (20 s), payment reconciler (5 min) and Mongo job lease.
- Admin payment exceptions list + manual reconcile endpoint.
- My bookings and booking detail with payment states and retry.
- Full payment test matrix and sandbox E2E (success, fail, cancel, duplicate, late).

**Prerequisites and dependencies**

- Sprint 5 complete (adapter, initiation, callback, state machine).
- Sandbox card/test credentials and a public callback URL.
- Sprint 4 booking UI and countdown available.

**Acceptance criteria (sprint demo)**

- A sandbox card payment confirms exactly one booking and one successful payment; the ticket-issuance seam is invoked once and is completed in Sprint 7.
- Failure and cancel return the user to the booking with seats retained until expiry; retry works.
- An abandoned booking expires after 10 minutes and releases its seats; the seat map reflects it.
- A stuck payment is resolved by the reconciler without manual intervention.
- The exceptions list shows a late-capture booking with its age and amount.

**Testing requirements**

- I-09, I-20..I-28 green; database assertions for one confirmation and one successful payment. Ticket uniqueness is asserted in Sprint 7 (T-0701/T-0704).
- Sandbox E2E success/fail/cancel/duplicate/late.
- Sweeper double-run test (two replicas) proves one expiry.
- Job freshness visible on `/health/ready`.

**Completion criteria**

- EP-06 Definition of Done is met and M3 is demoed.
- No unresolved S1/S2 defect in the payment path.
- The payment test report is committed with the release.

**Risks / notes**

- If sandbox confirmation is blocked by external setup, demo the validated-callback path with fixtures and keep M3 open — do not mark it green without a real sandbox round trip (PRD §12).

---

### Sprint 7 — Ticketing and verification

- **Duration:** 1 week (relative week 7).
- **Goal:** A confirmed booking produces a signed PDF ticket whose QR verifies, and tampering fails.
- **Roadmap phase:** 5 (part 1) · **Milestone:** — (M4 is Sprint 8).
- **Selected tasks:** T-0701, T-0702, T-0703, T-0704. **Effort:** 3.5 pd.

**Expected deliverables**

- Ed25519 key loading, `kid` rotation support and ticket issuance inside confirmation.
- Canonical payload + signature exactly as `BUSINESS_LOGIC.md` §8.1.
- On-demand PDF with QR fragment URL and correct download headers.
- Public verification API and page for valid/tampered/cancelled/out-of-window.
- Tamper suite (bit flip, wrong key, truncated, tampered seats, replay).

**Prerequisites and dependencies**

- Sprint 6 complete (confirmed booking path).
- Signing key generation and secret storage agreed; test-only key committed for vectors.
- No dependency on refunds.

**Acceptance criteria (sprint demo)**

- A confirmed booking downloads a PDF with PNR, trip, passengers, seats and a QR.
- Scanning the QR on a phone opens the verifier and shows a valid ticket.
- Editing the payload or seat list fails with `INVALID_TICKET` (`AC-50`).
- A cancelled booking shows `CANCELLED`, not `VALID`; an out-of-window ticket shows the explicit reason.
- The token never appears in the API access log or Referer.

**Testing requirements**

- Golden canonical payload + signature vector (test key).
- Tamper cases from T-0704, all asserting no state change.
- PDF text-extraction test; header assertions.
- Playwright flow 9 (verify states) + axe.

**Completion criteria**

- EP-07 Definition of Done is met.
- Private key is only in the secret store/runtime; no key material in the repo or logs.
- Verification is read-only and minimal-disclosure.

**Risks / notes**

- Key rotation is designed but only one key is active in v1. Document the overlap procedure; do not test rotation against production keys.
- The `/verify#token` fragment design is deliberate (G-04). Do not switch to a path segment.

---

### Sprint 8 — Cancellation, refunds, notifications

- **Duration:** 1 week (relative week 8).
- **Goal:** A passenger can cancel under policy, an admin can record a refund, and a trip cancellation is handled in chunks with emails.
- **Roadmap phase:** 5 (part 2 + 3) · **Milestone:** M4.
- **Selected tasks:** T-0801, T-0802, T-0803, T-0804, T-0805, T-0901, T-0902, T-0903. **Effort:** 3.5 pd.

**Expected deliverables**

- Passenger cancellation with the 24 h policy and immediate seat release.
- Admin manual refund with idempotency, amount cap, queue and audit.
- Chunked, resumable trip cancellation with per-booking refund eligibility.
- Admin/staff booking search, detail and reprint.
- Email outbox + four templates + retry job.
- Cancellation/refund/trip-cancel test suite.

**Prerequisites and dependencies**

- Sprint 7 complete (ticket PDF for reprint; confirmation path for refunds).
- Decision `D3` (refund fee policy) closed before the refund UI is finalized.
- Decision `D1` (Resend sender domain) already closed in Sprint 2.
- `ADR-013` manual refunds only; gateway refund remains flag-off.

**Acceptance criteria (sprint demo)**

- Cancelling 25 h before departure sets `refundEligible=true`; 23 h sets `false` (`AC-30`).
- Cancelled seats are immediately rebookable (I-08).
- An admin records a manual refund; the booking becomes `REFUNDED` with a unique reference and audit row.
- Cancelling a trip with 500 bookings cancels each exactly once, is resumable and fills the refund queue.
- A staff user can find a booking by PNR and reprint the ticket but cannot refund.
- Confirmation, cancellation, trip-cancel and refund emails are queued; a provider failure retries without blocking the booking.

**Testing requirements**

- AC-30 boundary, C7/C8/C9 races, refund cap, duplicate-key replay.
- Trip cancel 500-booking integration + resume-after-crash.
- Email outbox transient/permanent failure tests; one email per event.
- Playwright flows 6, 8, 10.

**Completion criteria**

- EP-08 and EP-09 Definitions of Done are met and M4 is demoed.
- Refund rows are immutable; no endpoint edits or deletes them.
- Every affected booking is cancelled exactly once and audited.

**Risks / notes**

- `D3` is listed by the roadmap as a Phase 4 decision, but refunds are implemented here (G-11). Close it before this sprint starts.
- Trip cancellation must mark the trip `CANCELLED` first; do not reverse the order to "cancel bookings then trip" — that allows new bookings during the job.

---

### Sprint 9 — Hardening

- **Duration:** 1 week (relative week 9).
- **Goal:** Production-grade security, observability, performance and accessibility evidence.
- **Roadmap phase:** 6 · **Milestone:** M5.
- **Selected tasks:** T-1001, T-1002, T-1003, T-1004, T-1005, T-1006, T-1007, T-1008, T-1009. **Effort:** 5.0 pd.

**Expected deliverables**

- Executed `SECURITY.md` §13 checklist with evidence.
- Verified headers/CSP/cookies/CSRF/rate limits.
- Audit coverage + `/admin/audit-logs` + PII redaction review.
- OTel traces, dashboards and alerts (fired in a drill).
- k6 load/soak report and query-plan review.
- axe/keyboard/screen-reader and compatibility report.
- Atlas restore drill with measured RTO/RPO.
- Runbooks for payment exceptions, trip cancel, key rotation, session revocation.
- ZAP baseline + dependency audit.

**Prerequisites and dependencies**

- Sprints 1–8 complete; all user-facing flows available.
- Decision `D7` (ID retention/legal review) closed or explicitly deferred.
- Staging environment with production-like data and gateway sandbox.

**Acceptance criteria (sprint demo)**

- The security checklist is signed; no high/critical finding remains.
- Alerts fire in a drill for 5xx rate, stuck payments and sweeper lag.
- p95 read ≤ 300 ms and booking write ≤ 800 ms at NFR-03 load; seat rush shows zero double bookings.
- Restore from backup into staging completes under 1 h and loses no more than 5 min (drill).
- axe has no serious/critical issues on search, seat map, checkout and verify.

**Testing requirements**

- Full CI suite + ZAP baseline + load scenarios from `TESTING.md` §8.
- Header/CSP assertions in Playwright; IDOR matrix remains green.
- Restore drill smoke suite; runbook dry run by a non-author.

**Completion criteria**

- EP-10 Definition of Done is met and M5 is demoed.
- All PRD §12 release criteria except the live-production items are green.
- No open S1/S2 defect; accepted risks recorded.

**Risks / notes**

- If load targets fail, fix indexes/queries or reduce scope of the test environment; do not lower NFR targets silently.
- `G-01` (rate-limit store) must be resolved before T-1002 can be signed off.

---

### Sprint 10 — Launch

- **Duration:** 1 week (relative week 10), followed by week-1 hypercare.
- **Goal:** A live service with real infrastructure, real catalogue and operator sign-off.
- **Roadmap phase:** 7 · **Milestone:** M6.
- **Selected tasks:** T-1101, T-1102, T-1103, T-1104, T-1105, T-1106. **Effort:** 4.0 pd.

**Expected deliverables**

- Production Atlas (M10+, PITR), API hosts, domains/TLS, secrets, log drain, uptime monitoring.
- Live SSLCommerz credentials + callback URLs + IP allowlist.
- Real catalogue and fares, with trip generation to the agreed horizon.
- Operator UAT per `TESTING.md` §11.
- Go-live + week-1 hypercare report.

**Prerequisites and dependencies**

- Sprint 9 complete and signed off.
- Live SSLCommerz account approved and credentials available.
- Operator availability for UAT and launch; support/on-call rota agreed.
- DNS control and certificate provisioning.

**Acceptance criteria (sprint demo)**

- Production health checks green on both app and API; a read-only smoke test passes.
- UAT checklist is signed; no open S1/S2.
- The first real booking completes search → payment → confirmed ticket → verification.
- Alerts and the status page work; the rollback path is tested.
- All `PRD.md` §12 release criteria are green.

**Testing requirements**

- Production smoke: health, version, public search, verification of a test ticket (read-only).
- UAT script including a controlled live payment, cancellation boundary, refund recording and restore confirmation.
- Post-launch: daily funnel/exception review during hypercare.

**Completion criteria**

- EP-11 Definition of Done is met and M6 is demoed.
- On-call rota, runbooks and status page are in use.
- Hypercare exit criteria are agreed; follow-ups are filed as new tasks.

**Risks / notes**

- Do not run destructive migration tests against production. Use a staging restore first (T-1007).
- A live payment must be operator-approved and low risk; never use a real customer card for testing.

---

## 5. Open decisions by sprint

No sprint should start with an undecided item that its tasks depend on. The table below mirrors `DECISIONS.md` and `EPICS_AND_TASKS.md` §15.

| Decision | Needed by | Blocks | Fallback if late |
| --- | --- | --- | --- |
| D5 - parent domain + cookie prefix | Sprint 1 (T-0101/T-0109), Sprint 2 (T-0203) | Preview cookie contract; CORS | **Closed:** `example.com` placeholder, `app.`/`api.`, `__Secure-`. Previews use bearer mode; production cookie gated in T-1101. |
| D1 — Resend sender domain and plan | Sprint 2 (T-0208), Sprint 8 (T-0901) | Verification/reset; all notifications | Use a stub in dev/CI; keep email best-effort and in-app ticket authoritative. |
| OD-1 - contract distribution | Sprint 1 (T-0103) | Client build, API types | **Closed:** private versioned package from the server repo. |
| OD-2 — auth user ID type | Sprint 2 (T-0204) | Ownership checks, indexes | Follow the installed adapter; one conversion boundary. |
| OD-3 — auth index ownership | Sprint 1 (T-0105) | First deploy, session performance | Explicit migration + readiness check. |
| OD-4 — Next session endpoint | Sprint 2 (T-0206) | Protected pages | `/api/v1/me`. |
| OD-5 - staging domains | Sprint 1 (T-0109) | Cookie E2E | **Closed:** Vercel preview + separate API preview, preview-only bearer fallback. |
| OD-7 - effort re-baseline | Sprint 1 (T-0101) | Sprint capacity, plan total | **Closed:** +1.0 pd; total 49.0 pd, Sprint 1 6.0 pd. |
| D2 — admin MFA vs IP allowlist | Sprint 2 (T-0207), Sprint 9 (T-1001) | Admin account protection sign-off | Block admin launch until decided; no public admin sign-up. |
| D4 — staff MFA in v1 | Sprint 2, Sprint 9 | Staff account protection | Treat staff as lower privilege; require D2 control for admins. |
| D6 — trip horizon 30 vs 60 days | Sprint 3 (T-0401/T-0402), Sprint 10 (T-1103) | Generation range; search validation | Use 30 for search, configurable generation cap, documented. |
| D3 — refund fee policy | Sprint 8 (T-0801/T-0802) | Refund amount UI and manual recording | Record 100% eligibility and let the admin decide per D3; never auto-deduct. |
| D7 — ID number retention/legal review | Sprint 9 (T-1003) | PII retention sign-off | Treat ID as optional and redact after 2 years; legal review before launch. |

---

## 6. Capacity and adjustment scenarios

The plan is deliberately adjustable. The sequence is stable; the calendar is not.

| Scenario | Effect | Adjustment |
| --- | --- | --- |
| **1 engineer** instead of 2 | ~18–20 relative weeks | Keep the same sprint order, merge tasks per sprint, move FE work after the BE seam it needs. Do not skip concurrency/payment tests. |
| **3 engineers** | ~7–8 relative weeks | Parallelize FE and BE lanes in S3–S8. Never parallelize two writers on the same transaction boundary (booking/payment). Keep one reviewer. |
| **Reviewer unavailable** | Throughput drops, quality risk rises | Do not bypass gates. Reduce sprint scope; do not merge unreviewed payment/auth changes. |
| **External account delay** (gateway/email/domain) | S5–S6, S8, S10 block | Pull forward documentation, tests, accessibility, or hardening tasks that do not need the account; keep the dependency order. |
| **A task exceeds 2 pd** | Sprint overload | Split it in `EPICS_AND_TASKS.md` first, then move the new task; do not silently absorb it. |
| **A Must requirement changes** | Rework across epics | Stop, update PRD/SRS and add an ADR; re-plan affected sprints before coding. |

### 6.1 Buffer policy

- Each sprint reserves at least 20% of nominal capacity for review, defect fixing and external waits.
- S5/S6 and S7/S8 carry extra contingency because gateway and key handling are the least predictable.
- A sprint that consumes its buffer must drop a `Medium`/`Low` task, not a test or a security control.

---

## 7. Continuous work (every sprint)

These are not separate tasks; they are part of the Definition of Done and the team's weekly rhythm:

- Backlog refinement: re-check task acceptance criteria and dependencies before planning.
- Code review by a second engineer for every PR; explicit review for payment, auth, refunds and seat allocation.
- Contract/OpenAPI regeneration and diff review.
- Docs update when behaviour or a decision changes.
- Dependency and secret scan results reviewed.
- Defect triage: S1 hotfix path, S2 next sprint, S3 backlog.
- Demo at the end of the sprint using seeded data and a scripted path.

---

## 8. Sprint completion checklist

A sprint is complete only when all of the following are true:

1. Every selected task meets its acceptance criteria in `EPICS_AND_TASKS.md`.
2. The sprint's named tests pass in CI, including any concurrency test.
3. The demo was performed on a deployed environment, not only locally.
4. No new S1/S2 defect is open in the sprint's area.
5. Contract/OpenAPI diff reviewed; docs updated where needed.
6. Audit events and PII redaction verified for any new mutation.
7. The next sprint's prerequisites are confirmed, including open decisions.
8. The risk register and dependency map are updated if order or scope changed.

---

## 9. Relationship to the roadmap

- Each sprint maps to one roadmap phase or a half of one; no phase is reordered.
- Sprint 3 combines Phase 2's two workstreams (catalogue + search) because they share the same milestone and can run in parallel.
- Sprint 5/6 split Phase 4; Sprint 7/8 split Phase 5. This is a scheduling device, not a scope change.
- The total effort (49 pd, after the `OD-7` re-baseline) and milestone order match `IMPLEMENTATION_ROADMAP.md`. The relative weeks mirror its indicative 9-10 week calendar; they are not commitments.

### 9.1 Known inconsistencies with the roadmap (not silently changed)

| # | Existing text | This plan | Recommendation |
| --- | --- | --- | --- |
| 1 | M0 (end W1) lists "health checks + auth pages". | Auth pages are in Sprint 2 (Phase 1). Sprint 1 demos shell + health. | Update the M0 demo line to "health checks + shell", or accept the stretch. |
| 2 | D3 is "needed by Phase 4". | Refunds are implemented in Sprint 8 (Phase 5). | Move the D3 deadline to Phase 5 in `DECISIONS.md`/roadmap. |
| 3 | Phase 2.5 needs availability before Phase 3.3 creates the booking-seat model. | The `bookingseats` model + index is created in Sprint 3 (T-0301). | Confirm the sequencing; otherwise search availability is knowingly wrong for one sprint. |
| 4 | Roadmap exit for Phase 3 says the seat map reflects reservations "within 5 s". | The design polls every 15 s with a 5 s cache. | Clarify whether 5 s is the cache TTL or the user-visible freshness target. |
| 5 | Roadmap says 49 pd over 9-10 weeks with 2 engineers. | 10 one-week sprints at ~4-8 pd planned each. | The remaining capacity is review/contingency; state it explicitly in planning. |

---

## 10. Definition of sprint done

Beyond the task-level DoD:

- The sprint goal is demonstrable to a non-engineer in under 10 minutes.
- The demo uses seeded data and a documented happy path plus at least one failure path.
- The next sprint can start without waiting on an unclosed decision or an unavailable account.
- The team can explain which invariant or requirement the sprint proved, and point to the test that proves it.

