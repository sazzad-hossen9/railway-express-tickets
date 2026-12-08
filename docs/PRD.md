# Product Requirements Document — Railway Express

**Status:** Draft for approval · **Version:** 1.0 · **Date:** 2026-12-08
**Owners:** Product (pending) · Engineering (pending)

---

## 1. Purpose

Railway Express is a web platform for reserving and buying intercity train tickets online. It replaces counter queues and phone bookings with a self-service flow: search a route, pick a dated trip, choose exact seats, pay, and receive a verifiable e-ticket.

This PRD defines the **MVP** and the boundaries around it. Anything not listed in §6 is out of scope for v1.

## 2. Problem

| Today | Consequence |
| --- | --- |
| Tickets sold at counters and by phone | Long queues, no visibility of remaining seats |
| Seat allocation done manually | Double-selling, disputes at boarding |
| No digital ticket | Lost paper tickets, slow gate checks |
| No cancellation trail | Revenue leakage, no auditability |

## 3. Objectives (12 months)

| ID | Objective | Measure |
| --- | --- | --- |
| O1 | Sell tickets end-to-end online | ≥ 60% of reservations via web |
| O2 | Never sell the same seat twice | 0 confirmed double-bookings; invariant enforced in DB, not UI |
| O3 | Predictable checkout | ≥ 90% of started payments complete; p95 checkout < 3 s excluding gateway |
| O4 | Verifiable tickets | 100% of tickets verifiable offline by signature |
| O5 | Operable by a small team | One deploy pipeline, one on-call runbook, ≤ 2 infra vendors |

## 4. Users and permissions

| Role | Description | MVP capabilities |
| --- | --- | --- |
| **Guest** | Not signed in | Search trips, view schedules, fares and seat availability |
| **Passenger** (`passenger`) | Registered customer | Everything a guest can do, plus: create a booking, pay, view/cancel own bookings, download ticket |
| **Counter staff** (`counter_staff`) | Station clerk | Read any booking by PNR, reprint ticket, verify tickets. **No** refund or price override in MVP |
| **Administrator** (`admin`) | Operations | Manage stations, routes, trains, schedules, trips, fares; view all bookings; cancel a trip; trigger manual refund; manage users |

Permission model: role-based, enforced server-side per endpoint (see `SECURITY.md`). There is no per-object sharing.

## 5. Scope

### 5.1 In scope (MVP)

1. **Search** — origin, destination, travel date; results show departure/arrival, duration, coach classes, fare, seats remaining.
2. **Seat selection** — coach-class seat map per trip with live availability; select up to 6 seats.
3. **Instant reservation** — selecting seats and submitting checkout reserves them atomically; there is no separate pre-checkout hold. The booking must be paid within 10 minutes.
4. **Checkout** — passenger details per seat, contact email/phone, fare summary; server-recalculated total.
5. **Payment** — SSLCommerz hosted checkout (cards and MFS wallets exposed by the gateway), BDT; 10-minute payment window.
6. **Confirmation** — booking + PNR + e-ticket PDF with signed QR; confirmation email (best-effort).
7. **My bookings** — list, detail, cancel (policy in §7), download ticket.
8. **Ticket verification** — public verification page and staff lookup by PNR/QR.
9. **Admin console** — catalogue CRUD, trip generation, booking oversight, manual refunds, trip cancellation.
10. **Audit trail** — every booking/payment/refund/admin state change recorded.

### 5.2 Explicitly out of scope (v1)

- Segment-wise (partial-journey) seat reuse, waitlists, RAC, unreserved/general class.
- Pre-checkout seat holds / timed carts (reserved for a later iteration; see `DECISIONS.md` ADR-020).
- Multi-operator tenancy, agency/commission model.
- Native mobile apps, offline ticketing, kiosk hardware.
- Automated refunds and partial refunds (manual admin action only in v1; gateway refund API is Phase 2).
- Loyalty, coupons, dynamic pricing, seat preference heuristics.
- Real-time train tracking, delay notifications, platform announcements.
- SMS delivery (email only; SMS is Phase 2).
- International cards/currencies beyond what SSLCommerz supports in BDT.

## 6. Functional requirements

IDs are referenced by `SRS.md`, tests and acceptance criteria.

### Discovery

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-01 | Search requires origin ≠ destination, a date within the published schedule horizon (default 30 days), and returns only trips with at least one seat in any class | Must |
| FR-02 | Search results are sorted by departure time and show per-class fare and remaining seat count | Must |
| FR-03 | Trip detail shows the full stop sequence with arrival/departure times and the seat map for a chosen class | Must |
| FR-04 | Sold, reserved and available seats are visually distinct; the map refreshes at most every 15 s and on demand | Must |

### Booking

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-10 | Only authenticated passengers can create bookings; anyone may view availability | Must |
| FR-11 | Seat reservation is all-or-nothing: if any requested seat is unavailable, no booking is created and nothing is charged | Must |
| FR-12 | A booking reserves its seats for a 10-minute payment window; expiry releases them automatically | Must |
| FR-13 | A booking can contain 1–6 seats, one passenger per seat, on a single trip | Must |
| FR-14 | Passenger fields: full name, age, gender, seat, optional ID number; contact email and phone required | Must |
| FR-15 | The server recomputes fares from the fare table; client-supplied amounts are ignored | Must |
| FR-16 | Creating a booking atomically reserves the seats and issues a PNR | Must |
| FR-17 | A booking awaiting payment expires after 10 minutes and releases its seats | Must |
| FR-18 | A booking can be paid exactly once; repeated payment attempts reuse the same payment intent until it expires | Must |
| FR-19 | Abandoned or failed payments return the passenger to checkout with seats retained until expiry | Must |

### Payment and ticketing

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-20 | Payment is initiated server-side; the browser is redirected to SSLCommerz and never sees the store password | Must |
| FR-21 | A booking becomes `CONFIRMED` only after server-side validation with SSLCommerz, never from redirect parameters alone | Must |
| FR-22 | Confirmation is idempotent: repeated IPN/redirect processing produces exactly one ticket | Must |
| FR-23 | If payment succeeds after the booking has expired or its seats were resold, the booking is flagged `PAYMENT_EXCEPTION` and queued for refund | Must |
| FR-24 | A confirmed booking yields one e-ticket PDF per booking with all seats and a signed QR | Must |
| FR-25 | Tickets are verifiable without network access using the embedded signature; status checks require the API | Must |
| FR-26 | Ticket PDF and booking detail are accessible only to the owning passenger, staff, or admin | Must |

### Cancellation and refunds

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-30 | A passenger may cancel a confirmed booking until 24 h before departure | Must |
| FR-31 | Cancellation releases seats immediately and marks the booking `CANCELLED`; refund eligibility is recorded | Must |
| FR-32 | Refunds are executed manually by an admin against the gateway; the system records amount, reference and operator | Must |
| FR-33 | Cancelling an unpaid booking is a no-op that releases seats | Must |
| FR-34 | Admin trip cancellation cancels all bookings on that trip and marks each refund-eligible | Must |

### Administration

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-40 | Admins manage stations, routes, route stops, trains, coaches/seats, schedules, trips and fares | Must |
| FR-41 | Trips are generated from a schedule for a date range; regeneration never duplicates a trip | Must |
| FR-42 | Fare rows are defined per route segment and coach class; missing fare blocks publishing a trip | Must |
| FR-43 | Admin can search bookings by PNR, email, phone, trip and status | Must |
| FR-44 | Every admin mutation is audited with actor, before/after and timestamp | Must |
| FR-45 | Staff can look up a booking by PNR and reprint its ticket | Should |

### Notifications

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-50 | Confirmation email with ticket PDF is sent within 60 s of confirmation (retryable, best-effort) | Should |
| FR-51 | Cancellation email is sent on passenger or trip cancellation | Should |

## 7. Business rules (summary)

Full rules, state machines and edge cases live in `BUSINESS_LOGIC.md`.

| ID | Rule |
| --- | --- |
| BR-01 | One seat = one passenger on one trip. No seat may have two active reservations. |
| BR-02 | Every booking is tied to exactly one trip, one class and 1–6 seats. |
| BR-03 | A booking reserves its seats immediately; the reservation lapses 10 minutes after creation if unpaid. The window is server-authoritative (`Asia/Dhaka`). |
| BR-04 | Fares are server-computed and currency is BDT with 2 decimals. |
| BR-05 | Cancellation ≥ 24 h before departure: 100% refund-eligible. Any gateway-fee deduction is a policy decision (D3) applied manually, never silently. < 24 h: no refund. |
| BR-06 | A trip cancelled by the operator refunds 100%. |
| BR-07 | Payments are only accepted through the gateway; cash/counter sales are not part of v1. |
| BR-08 | A PNR is unique, immutable, 10 characters, and never reused. |
| BR-09 | One passenger account may hold at most 2 unpaid bookings and 10 seats across active bookings at a time. |
| BR-10 | All times are stored in UTC; display and policy cut-offs use `Asia/Dhaka`. |

## 8. User journeys

### J1 — Book a ticket (happy path)

1. Guest searches Dhaka → Chattogram for a date; sees 3 trips with fares and availability.
2. Opens a trip, chooses "AC Chair", sees the seat map, selects seats 12A and 12B.
3. Prompted to sign in; returns to the same trip with the selection preserved client-side. If a seat was taken meanwhile, it is shown as unavailable.
4. Enters passenger details and contact; server returns the authoritative total.
5. Submitting checkout atomically reserves the seats and opens a 10-minute payment window.
6. Redirected to SSLCommerz, pays with card.
7. Gateway redirects back; server validates the transaction, confirms the booking, shows PNR and ticket.
8. Email with PDF arrives; ticket QR is scannable at the gate.

### J2 — Payment fails or is abandoned

1. Passenger returns via `fail`/`cancel` URL or closes the tab.
2. Booking stays `PENDING_PAYMENT` with a visible countdown.
3. Passenger retries from "My bookings" while the window is open; after expiry seats are released and the booking becomes `EXPIRED`.
4. No ticket, no charge (gateway-side failures) or flagged exception (charged but not confirmed).

### J3 — Cancellation

1. Passenger opens a confirmed booking ≥ 24 h before departure and cancels.
2. Seats are released, booking becomes `CANCELLED`, refund eligibility is recorded.
3. Admin processes the refund in the console and records the gateway reference.
4. Cancellation email is sent.

### J4 — Gate verification

1. Staff scans the QR; the verifier checks the signature locally, then the API checks booking status and trip date.
2. If valid and unused, the response shows passenger and seat list. Re-scans are flagged as "already used" only if the operator enables boarding marks (Phase 2); v1 shows status without mutating.

### J5 — Operator cancels a trip

1. Admin cancels a trip with a reason.
2. All non-cancelled bookings on the trip are cancelled; seats are released; each booking is marked refund-eligible at 100%.
3. Affected passengers are emailed; the refund queue lists every booking.

## 9. Non-functional requirements

| ID | Area | Requirement |
| --- | --- | --- |
| NFR-01 | Correctness | Zero double-booked seats under concurrent load (verified by race tests). Availability is a DB invariant, never a UI check. |
| NFR-02 | Performance | p95 API ≤ 300 ms for reads, ≤ 800 ms for booking writes, excluding gateway. Seat map ≤ 200 KB. |
| NFR-03 | Capacity | 200 concurrent checkouts, 50 booking attempts/s at peak, 30-day schedule horizon, 2M bookings/year headroom. |
| NFR-04 | Availability | 99.5% monthly for search and booking. Payment availability limited by gateway. |
| NFR-05 | Durability | RPO ≤ 5 min, RTO ≤ 1 h. Mongo replica set with daily snapshots and PITR. |
| NFR-06 | Security | OWASP ASVS L2 for auth/payment paths; no card data stored; all money-moving endpoints idempotent and audited. |
| NFR-07 | Privacy | Collect only fields needed for travel and contact; PII encrypted at rest; retention and deletion defined in `SECURITY.md`. |
| NFR-08 | Accessibility | WCAG 2.1 AA for search, seat map (keyboard navigable) and checkout. |
| NFR-09 | Observability | Structured logs with request/trace IDs, metrics for booking/payment outcomes, alerts on stuck payments. |
| NFR-10 | Localization | English UI in v1; all strings externalized, BDT and `Asia/Dhaka` fixed. |
| NFR-11 | Compatibility | Last 2 versions of Chrome, Edge, Firefox, Safari; 360 px minimum width. |
| NFR-12 | Maintainability | TypeScript strict, shared request/response contracts, single migration path for schema changes. |

## 10. Assumptions (unconfirmed)

| ID | Assumption | Impact if false |
| --- | --- | --- |
| A1 | Single operator (the railway), no tenant isolation | Multi-tenancy would touch every collection and endpoint |
| A2 | Whole-journey booking only; a seat is sold origin→destination for the full trip | Segment reuse would require availability per segment and different indexes |
| A3 | Seat numbers are static per train/coach; no dynamic coach composition | Would need per-trip seat materialization |
| A4 | SSLCommerz merchant account in BDT with IPN configured | Different gateway changes payment module only |
| A5 | Payment settles synchronously from the platform's perspective (validation confirms success); settlement/payout is out of scope | Reconciliation design needed |
| A6 | Resend is available for transactional email; sender domain can be verified | Confirmation becomes in-app only |
| A7 | Refunds are manual in v1, executed in the gateway dashboard | Automated refunds pull Phase 2 work forward |
| A8 | Fares are fixed per segment/class, no dynamic pricing | Pricing engine required |
| A9 | Counter staff authenticate like passengers with a `counter_staff` role | A separate internal IdP would be required |
| A10 | Traffic is Bangladesh-first; latency budget assumes a Singapore/India region | Region choice revisited at deployment |
| A11 | Email verification is not required to complete a booking in v1 (recommended, not enforced) | Fraud/contactability policy changes; booking gate added |
| A12 | No pre-checkout seat hold in v1; reservation begins at booking creation (ADR-020) | Users lose selections to faster buyers; holds added in a later iteration |

## 11. Success metrics

- Booking funnel: search → trip view → seats selected → booking created → payment started → confirmed.
- Booking conflict rate (`SEAT_UNAVAILABLE` at submit); booking expiry rate; payment failure rate by gateway status.
- Double-booking incidents (target 0), payment exceptions per 1,000 bookings (< 1).
- Ticket verification success rate; median verification time.
- Support contacts per 100 bookings.

## 12. Release criteria (MVP)

1. All `Must` requirements implemented and covered by the test plan in `TESTING.md`.
2. Concurrency suite proves no double-booking at 50 parallel attempts on one seat.
3. Payment sandbox matrix passes: success, failure, cancel, duplicate IPN, late IPN.
4. Restore-from-backup drill executed and timed.
5. Security checklist in `SECURITY.md` signed off; secrets and CORS verified in staging.
6. Runbook covers payment exceptions and trip cancellation.

## 13. Open questions

| ID | Question | Blocks |
| --- | --- | --- |
| Q1 | Confirm single-operator assumption and whether staff/counter sales are needed in v1 | Roles, payment scope |
| Q2 | Confirm 24 h cancellation cut-off and refund fee policy | BR-05, refund UI |
| Q3 | Confirm schedule horizon (30 days) and whether advance booking beyond it is required | Trip generation |
| Q4 | Confirm Resend sender domain and plan (provider resolved: Resend) | FR-50 |
| Q5 | Confirm whether ID number is mandatory for travel (legal requirement) | Passenger schema |
