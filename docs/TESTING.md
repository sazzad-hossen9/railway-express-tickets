# Testing Strategy — Railway Express

**Status:** Draft for approval · **Version:** 1.0 · **Date:** 2026-12-08
**Scope:** every deliverable in `docs/` · **Verification loop:** lint → typecheck → unit → integration → e2e → load → security

---

## 1. Principles

1. **Invariants are tested against the database, not mocks.** Double-booking prevention is only proven with concurrent requests against a real MongoDB replica set.
2. **Money and state machines get the most coverage.** A bug in a seat map is cosmetic; a bug in confirmation is a financial incident.
3. **Every acceptance criterion in `SRS.md` §12 maps to at least one automated test.**
4. **No test touches production.** Sandbox gateway credentials only; synthetic PII only.
5. **Deterministic by default.** Injected `clock`, seeded RNG for PNR/ticket numbers, fixed fixtures.

## 2. Test pyramid

| Layer | Tool | Count target | Runs |
| --- | --- | --- | --- |
| Unit | Vitest | 250+ | Every commit, < 30 s |
| Contract | Vitest + Zod/OpenAPI diff | 40+ | Every PR |
| Integration | Vitest + Supertest + `mongodb-memory-server` (replica set) | 120+ | Every PR |
| E2E | Playwright | 25 flows | Every PR (preview deploy) |
| Load/concurrency | k6 + custom Node runner | 6 scenarios | Nightly + pre-release |
| Security | ZAP baseline, authz matrix, dependency audit | continuous | Nightly + pre-release |
| Accessibility | axe-core in Playwright | all public/checkout pages | Every PR |

Coverage targets (guideline, not a gate): 90% lines in the server `booking`, `payment`, `ticket` modules; 80% overall in `railway-express-tickets-server/src`; 70% in `railway-express-tickets-client` (server logic + hooks). Each repository reports its own coverage; no combined report is required.

## 3. Test environments

| Environment | Data | Gateway | Purpose |
| --- | --- | --- | --- |
| Local | `mongodb-memory-server` or Docker replica set | Stub + sandbox | Dev loop |
| CI | Ephemeral Mongo replica set (service container), isolated DB per worker | Stub; one sandbox smoke job | Automated gates |
| Staging | Atlas M0/M10, seeded catalogue | SSLCommerz sandbox | E2E, UAT, migration rehearsal |
| Production | Real | Live | Smoke only (read-only + health) |

Rules: each worker gets `railway_express_test_<workerId>`; teardown drops it; no shared state between tests; integration tests may not depend on execution order.

## 4. Unit tests

| Area | Cases |
| --- | --- |
| Fare calculation | exact pair, missing fare, zero/negative, below gateway minimum, rounding to poisha, snapshot immutability |
| PNR/ticket numbers | length, alphabet, uniqueness under seeded collision, retry limit |
| State machines | every legal transition, every illegal transition, idempotent replays |
| Expiry policies | 24 h boundary (exact, ±1 s), 30 min cut-off, 10 min payment window, DST-free Dhaka assumptions |
| Booking validation | seat count 1/6/7, duplicate seats, mixed classes, mismatched passenger/seat arrays |
| Phone/email normalization | `01…`, `+880…`, invalid, unicode names |
| Ticket token | canonicalization stability, signature verify, tampered payload, wrong key, truncated token |
| Gateway mapping | each SSLCommerz status → internal state; amount parsing to poisha |
| Error mapping | `AppError` → HTTP code/body; no stack traces |
| Money formatting | integer-only arithmetic, display formatting |

## 5. Contract tests

- The server-owned `contracts/` schemas are the source of truth. Server tests assert every documented example in `API_SPECIFICATION.md` parses.
- CI generates OpenAPI 3.1 from Zod and fails on an uncommitted diff; the release publishes the artefact (`OD-1`).
- A client "consumer" test suite runs the API layer against recorded responses (MSW) using the pinned contract version, to catch breaking shape changes.
- Error catalogue parity test: every `code` in the spec exists in the shared enum and vice versa.
- Role/permission matrix test: each route declares `auth` metadata; the test asserts it matches `SECURITY.md` §4.

## 6. Integration tests (API + Mongo)

Setup: Express app factory (`createApp(deps)`) with real Mongo connection, stubbed gateway/mailer, injected clock. No network.

### 6.1 Booking invariants

| ID | Test | Expected |
| --- | --- | --- |
| I-01 | Two parallel bookings for one seat | 1× 201, 1× 409, one active seat row, no charge for the loser |
| I-02 | 7 seats in one booking | 400 (1–6 limit) |
| I-03 | Seats from two classes | 400 `VALIDATION_ERROR` |
| I-04 | Duplicate booking with same idempotency key | 201 then replayed 201, one booking, one seat set |
| I-05 | Booking after the seat was taken | 409 `SEAT_UNAVAILABLE`, no booking, no seat rows |
| I-06 | Force failure after the booking insert | transaction rollback: no booking, no seat rows, no PNR |
| I-07 | 50 parallel booking creations for the same seats | exactly one success; 49 clean 409s |
| I-08 | Cancel booking, immediately rebook same seat | success; old seat rows `active:false` |
| I-09 | Expiry sweeper twice in parallel | booking expires once, seats released once |
| I-10 | PNR collision (seeded) | retry succeeds; no duplicate |
| I-11 | User with 2 unpaid bookings creates a third | 409 `UNPAID_BOOKING_LIMIT` |
| I-12 | User with 10 active seats tries 6 more | 409 `ACTIVE_SEAT_LIMIT` |

### 6.2 Payment

| ID | Test | Expected |
| --- | --- | --- |
| I-20 | Valid callback with `val_id` | booking `CONFIRMED`, one ticket, one email |
| I-21 | Duplicate IPN | 200, no state change, one ticket |
| I-22 | Callback with forged amount | no confirm, alert event, payment unchanged |
| I-23 | Validation API timeout | 502, booking stays pending, retry later confirms |
| I-24 | Success after booking expired | `PAYMENT_EXCEPTION`, refund task, no ticket |
| I-25 | `verify_sign` mismatch | 400, no validation call |
| I-26 | `risk_level=1` | no automatic confirm, exception |
| I-27 | Payment initiation twice | same `tranId` reused while active |
| I-28 | Gateway returns `INVALID_TRANSACTION` | no confirm, payment flagged for investigation |

### 6.3 Authorization (IDOR matrix)

For every protected endpoint, assert: unauthenticated → 401; wrong role → 403; other user's resource → 404; owner → 200. Cover bookings, tickets, refunds, admin routes. Include staff vs passenger and admin vs staff.

### 6.4 Catalogue and admin

- Route validation: non-contiguous seq, decreasing distance, duplicate station, < 2 stops.
- Trip generation twice → idempotent; non-operating weekday skipped; past date rejected.
- Fare missing → trip not bookable and publish blocked.
- Soft-disable referenced station → 409.
- Trip cancel with 500 bookings → chunked, resumable, every booking cancelled once, refund queue populated.
- Audit entry written for every mutation with actor/requestId.

### 6.5 Session sharing

- **Server contract test:** sign in against the API, assert the `Set-Cookie` attributes (`Domain`, `HttpOnly`, `Secure`, `SameSite`, prefix) and that the same cookie returns the same `userId`/`role` from `getSession` and `/me`.
- **Client E2E (localhost staging pair):** sign in from the web origin, navigate to a protected page, and call a protected API route; the API must accept the cookie. Preview deployments use the bearer fallback and are not counted as proof.
- **Production cookie gate (`T-1101`):** on the real parent domain, assert the `__Secure-` cookie and a protected page + API call before go-live.
- Banned user with a live cookie → 401 immediately.
- Expired/revoked session → 401.
- API unavailable during a protected page render → fail closed (no authenticated content).

## 7. End-to-end (Playwright)

Flows (staging, sandbox gateway stub in a dedicated mode):

1. Guest search → trip detail → seat map renders and is keyboard navigable.
2. Sign-up → email verify (stubbed) → sign-in.
3. Select seats → checkout → pay (stub success) → ticket visible and downloadable.
4. Payment failure → retry path → success.
5. Payment cancel → booking visible with countdown → expires → seats released.
6. Cancel eligible booking → refund state shown; ineligible booking blocked with policy copy.
7. Admin: create station → route → fare → generate trips → appears in search.
8. Admin: cancel trip → affected bookings cancelled, refund queue shows rows.
9. Ticket verify page: valid, tampered, cancelled, out-of-window.
10. Staff: PNR lookup → reprint PDF.
11. Mobile viewport (360 px) for search/seat map/checkout.
12. Slow network (3G profile) on checkout: no double submission, no duplicate booking.

Rules: no `page.waitForTimeout`; use role/test-id selectors; each test owns its data; gateway stub mode is a server flag, never a client-only mock.

### 7.1 Interim catalogue search (ADR-027)

While dated trips do not exist, `/search` and `GET /api/v1/trains/search` carry these checks. They move to the `/trips` suite when it replaces them.

API (integration, real Mongo replica set):

1. Only `active` trains with non-null `fromStation`, `toStation` and `durationMinutes` are returned; legacy rows and inactive trains never appear.
2. `from`/`to` match case-insensitively and exactly; `test.*` matches nothing (regex is escaped), and a partial station name does not match.
3. Supplying only `from` or only `to` searches that endpoint; supplying the same station twice returns `400 VALIDATION_ERROR`; `sort` outside `{duration, code}` returns `400`.
4. `sort=duration` orders ascending by `durationMinutes`, `sort=code` by `code`; both stay deterministic across equal values.
5. More than 50 matches returns exactly 50 with `meta.limit = 50`.
6. The payload contains only `id`, `code`, `name`, `fromStation`, `toStation`, `durationMinutes` — never `createdBy`, `createdAt` or `updatedAt`.
7. `GET /trains/stations` counts only active trains and returns `{name, trainCount}`.
8. `Cache-Control` is `public, s-maxage=30` for search and `public, s-maxage=300` for stations.

Browser (Playwright, guest session — no sign-in):

9. `/search?from=…&to=…&sort=code` renders the committed search on first paint, keeps guest access and shows the URL in sync after a new search.
10. Deep link with the same station in both fields shows the inline validation message and fires no request.
11. Duration filter, sort toggle and the mobile edit/filter/sort sheets update the result count in the `aria-live` region; the empty state offers "Search all trains".
12. API failure renders the retry card; a retry recovers without a full page reload.
13. Desktop (1440 px) and mobile (360–390 px) have no horizontal overflow, and axe reports no serious/critical issues.

### 7.2 Provisional trips and the booking flow (ADR-028)

While trips are derived from the train summary and payment is deferred, these checks prove the parts that already exist. They move to the full booking suite when catalogue seats, fares and payment land.

API (integration, real Mongo replica set):

1. A trip opens for an active train with a complete service summary and a date inside today … today+30; opening it twice returns the same trip id (lazy upsert is idempotent).
2. A malformed train id, an impossible date, a date beyond the horizon, an inactive train and a train without `fromStation`/`toStation`/`durationMinutes` are rejected with `400`/`404` and create nothing.
3. The seat map lists the whole class layout, rejects an unknown `classCode` with `400`, and reports `AVAILABLE` for every seat on a fresh trip.
4. `POST /bookings` without a session is `401`; with a session and no `Idempotency-Key` it is `400` and creates nothing.
5. A mismatched `expectedTotalPoisha` is `409 STATE_CONFLICT` with `reason: PRICE_MISMATCH`; no booking row is written.
6. A normal create answers `201`, `PENDING_PAYMENT`, one active `bookingseats` row per seat, and a 10-character PNR.
7. The same `Idempotency-Key` and payload replays with `200`, `Idempotency-Replayed: true` and the same booking id; the same key with different seats is `422 IDEMPOTENCY_MISMATCH`.
8. A second passenger booking the same seats gets `409 SEAT_UNAVAILABLE` with `details.seatLabels`, and those seats read `RESERVED` on the seat map.
9. A foreign booking id answers `404` for another passenger; staff and admin may read it.
10. The fourth unpaid booking answers `409` with `reason: UNPAID_BOOKING_LIMIT`.
11. Cancelling a pending booking releases its seats (map back to `AVAILABLE`) and a second cancel is `409`.
12. Freed seats can be booked again by another passenger.

Browser (Playwright, signed-in passenger):

13. Search → "View seats" → date/class/seat selection → passenger details → review → confirm lands on the booking detail with a PNR, a live 10-minute countdown and "no payment taken" copy.
14. The seat labels on passenger, review and detail screens are identical and coach-qualified (`S1-1A`), never doubled (`S1-S1-1A`).
15. Reloading the review step keeps the draft; a changed draft gets a fresh idempotency key, so a double submit creates one booking.
16. Cancelling from the detail dialog moves the booking to `CANCELLED`, and the seats are free on the seat map again.
17. `/bookings` lists only the caller's bookings, the status filters return the right subsets, and the list refreshes itself after a hold expires.
18. Signed-out visits to `/bookings`, `/bookings/new`, `/bookings/new/review` and `/bookings/[id]` redirect to `/sign-in?next=…`; the API still answers `401` on its own.

## 8. Concurrency and load (k6)

| Scenario | Load | Pass criteria |
| --- | --- | --- |
| Seat rush | 200 VUs, 50 booking creations/s on 20 seats | 0 double bookings; p95 < 800 ms |
| Search | 500 VUs for 5 min | p95 < 300 ms, error < 0.1% |
| Checkout funnel | 100 VUs, select→book→initiate | funnel success ≥ 90%, no 5xx |
| Payment callbacks | 50/s duplicate IPNs | one confirmation per booking; p95 < 200 ms |
| Admin bulk cancel | 2k bookings on one trip | completes < 60 s, resumable |
| Soak | 2 h at 50% peak | no memory growth > 10%, no connection leak |

Concurrency tests assert database state afterwards (counts, unique indexes), not just HTTP codes. Results are published per release.

## 9. Security testing

- **Authz matrix** in CI (see §6.3).
- **ZAP baseline** against staging: no high findings.
- **Dependency audit:** `npm audit --audit-level=high` blocks CI; Renovate PRs weekly.
- **Secret scanning:** gitleaks in pre-commit and CI.
- **Input fuzzing:** property tests for Zod schemas (unicode, long strings, `$` keys, prototype pollution keys).
- **Payment abuse:** forged callbacks, replay, mismatched amount/currency/tran_id, unknown `tran_id`, oversized bodies.
- **Ticket forgery:** bit-flip payload, re-signed with wrong key, expired token, replay.
- **Rate limits:** verify 429 + `Retry-After` for booking creation and auth endpoints.
- **Headers/CSP:** automated header assertions in Playwright; no console CSP violations on key pages.

## 10. Accessibility and UX

- axe-core: zero serious/critical issues on search, seat map, checkout, verification.
- Seat map: focusable seats, `aria-label` with seat label + status, arrow-key navigation, announcements for sold seats.
- Contrast and focus states validated.
- Payment-window countdown announces remaining time; expiry shows a clear "seats released" message.

## 11. Manual UAT checklist (pre-release)

- [ ] Sandbox payment with a real test card completes and the ticket matches the booking.
- [ ] Sandbox failure and cancel paths behave as specified.
- [ ] Gateway IPN received in staging (tunnel/public URL) and logged correctly.
- [ ] Ticket PDF opens, QR scans, verifies on a phone.
- [ ] Cancellation cut-off tested around the boundary with a production-like clock.
- [ ] Admin creates a full route/schedule/trip/fare and a passenger books it.
- [ ] Trip cancellation emails and refund queue verified.
- [ ] Restore from backup into staging and run the smoke suite.
- [ ] Rollback rehearsal for the current release.

## 12. CI pipeline

```yaml
jobs:
  verify:      lint · typecheck · unit · contract · build
  integration: mongo replica set service · API integration · concurrency smoke
  e2e:         deploy preview → Playwright (stubbed gateway) · axe
  security:    npm audit · gitleaks · ZAP baseline (nightly)
  load:        k6 (nightly / release branch)
  openapi:     generate + diff check
```

Gates: any failing job blocks merge. `main` is protected; deployment requires green `verify`, `integration`, `e2e`. Migrations run before the new API version starts (expand/contract), with a documented rollback.

## 13. Test data and fixtures

- Factories: `makeStation`, `makeRoute`, `makeTrip`, `makeBooking`, `makePayment`, `makeTicket`.
- Seeded RNG for deterministic PNR/ticket numbers; never depend on random values in assertions.
- Golden fixtures for ticket canonical payload and PDF content (text extraction, not byte compare).
- Clock: `clock.set('2026-12-10T05:29:59Z')` style helpers for boundary tests.
- No real emails/phones; use `example.com` and `+8801700000000` ranges.

## 14. Defect policy and flake control

- Any flaky test is quarantined within 24 h with an owner and a tracking issue; quarantined tests do not gate releases but are reported.
- No retries in integration tests; E2E gets at most 1 retry, and every retry is logged.
- A production incident requires a regression test merged before the fix is closed.
- Bug severity: S1 money/double-booking/auth bypass (hotfix + postmortem), S2 broken flow, S3 cosmetic.

## 15. Traceability

| Requirement group | Tests |
| --- | --- |
| FR-01..FR-04 (search/map) | Unit fare, API integration, E2E 1, axe |
| FR-10..FR-19 (booking/reservation) | I-01..I-12, §7.2 1–18, E2E 3/5/12 |
| FR-20..FR-26 (payment/ticket) | I-20..I-28, E2E 3/4/9, security abuse suite |
| FR-30..FR-34 (cancel/refund) | I-08, I-24, E2E 6/8, UAT |
| FR-40..FR-45 (admin) | Integration §6.4, E2E 7/8/10 |
| FR-50..FR-51 (email) | Outbox integration, staging smoke |
| NFR-01 (no double booking) | I-01, I-07, k6 seat rush |
| NFR-02/03 (performance) | k6 §8 |
| NFR-05 (durability) | Restore drill (UAT) |
| NFR-08 (accessibility) | axe + manual keyboard pass |
