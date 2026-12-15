# Software Requirements Specification — Railway Express

**Status:** Draft for approval · **Version:** 1.0 · **Date:** 2026-12-08
**Companion docs:** `PRD.md` (why/what), `SYSTEM_DESIGN.md` (how), `API_SPECIFICATION.md` (wire contract), `BUSINESS_LOGIC.md` (state machines).

---

## 1. Scope

This SRS makes the MVP in `PRD.md` §5 testable. It defines actors, use cases, detailed behaviour, validation, error semantics and acceptance criteria. It is the source of truth when the PRD and this document disagree on behaviour; conflicts are resolved in `DECISIONS.md`.

## 2. Definitions

| Term | Meaning |
| --- | --- |
| **Station** | A stop on the network. |
| **Route** | Ordered list of stations a train serves, with distance and offset from origin. |
| **Schedule** | A recurring service pattern: route + departure time + operating days. |
| **Trip** | One dated run of a schedule (`scheduleId` + `serviceDate`), the unit that is sold. |
| **Coach class** | Sellable class on a train (e.g. AC Chair, Snigdha). |
| **Seat** | Physical seat in a coach, identified by coach code + seat number. |
| **Reservation** | Active `BookingSeat(active:true)` that prevents another booking from taking the seat. Created with the booking, not before. |
| **Booking** | A passenger's purchase intent for 1–6 seats on one trip; owns a PNR. |
| **PNR** | Passenger Name Record — public booking reference. |
| **Ticket** | Signed artefact (PDF + QR payload) proving a confirmed booking. |
| **Payment window** | 10 minutes from booking creation to confirmed payment. |

## 3. Actors

| Actor | Authentication | Trust boundary |
| --- | --- | --- |
| Guest | none | Public endpoints only |
| Passenger | Better Auth session, role `passenger` | Own bookings only |
| Counter staff | Better Auth session, role `counter_staff` | Read bookings by PNR, reprint tickets, verify |
| Admin | Better Auth session, role `admin` | Full catalogue + booking operations |
| SSLCommerz | Shared secret + source validation via API call | Payment callbacks only |
| Scheduler | In-process worker lease in Mongo | Expiry and trip generation |

> A user has exactly one role. Roles are stored on the Better Auth `user` document and are **never** accepted from client input; only an admin (or seed script) can assign them. Staff accounts are provisioned by an admin.

## 4. Use cases

### UC-01 Search trips

- **Actor:** Guest, Passenger
- **Trigger:** `GET /api/v1/trips?from=&to=&date=`
- **Preconditions:** Stations exist; date is within today..today+30 (`Asia/Dhaka`).
- **Main flow:** validate params → resolve station pair against active routes → find trips whose route contains both stops in order → compute fare per class → compute remaining seats per class → return sorted by departure.
- **Alternate:** No trips → `200` with empty array (not `404`).
- **Postconditions:** none (read-only, cacheable for 30 s).
- **Acceptance:** AC-01..AC-03.
- **Interim (ADR-027):** until stations, routes, schedules and trips exist, the search screen reads the train catalogue through the provisional `GET /api/v1/trains/search`. It matches `from`/`to` against the train's `fromStation`/`toStation` (case-insensitive exact), returns only active trains with a complete service summary, capped at 50, and shows duration instead of fare or seat availability. Same station twice is `400 VALIDATION_ERROR`. This section of UC-01 is replaced when the dated search ships.

### UC-02 View seat map

- **Actor:** Guest, Passenger
- **Trigger:** `GET /api/v1/trips/:tripId/seat-map?classId=`
- **Rules:** returns every seat in the class with `status ∈ {AVAILABLE, RESERVED, BOOKED}` and, for `RESERVED`, the booking's payment-window end. Guests see status; selection is client-side until checkout.
- **Acceptance:** `RESERVED` means a `PENDING_PAYMENT` booking seat; `BOOKED` means a `CONFIRMED` booking seat.

### UC-03 Select seats

- **Actor:** Guest, Passenger
- **Trigger:** client-side selection on the seat map.
- **Preconditions:** trip is bookable (not departed, not cancelled); 1–6 seats; all seats belong to one class on that trip.
- **Main flow:** the client marks seats and computes a provisional total from the displayed fares. No server state is created.
- **Failure:** a seat shown as available may be taken before submit; this is detected at UC-04 and reported without charging the passenger.
- **Acceptance:** selection survives sign-in (client-side) and never blocks inventory.

### UC-04 Create booking (reserve seats)

- **Actor:** Passenger
- **Trigger:** `POST /api/v1/bookings` with `tripId`, passengers (each with `seatId`), contact.
- **Preconditions:** authenticated; trip bookable; 1–6 seats, one class; user has < 2 unpaid bookings and < 10 seats across active bookings.
- **Main flow (single transaction):** validate availability by inserting `BookingSeat(active:true)` under the partial unique index → recompute fare → create `Booking` (`PENDING_PAYMENT`, `expiresAt = now + 10 min`) → return PNR, seats and amount.
- **Failure:** any seat already reserved/booked → `409 SEAT_UNAVAILABLE` with the offending seats; the transaction aborts, so no booking and no seats are created. No payment has occurred.
- **Acceptance:** AC-14..AC-17.

### UC-05 Pay booking

- **Actor:** Passenger, SSLCommerz
- **Trigger:** `POST /api/v1/bookings/:id/payments`
- **Main flow:** require `PENDING_PAYMENT` and unexpired → create/reuse a `Payment` (`INITIATED`, unique `tranId`) → call SSLCommerz session API with server-computed amount → return `gatewayUrl`.
- **Callback:** gateway redirects browser to `success`/`fail`/`cancel`; gateway also POSTs IPN. The server **must** call the validation API with `val_id` before confirming (`BUSINESS_LOGIC.md` §6).
- **Outcome:** `CONFIRMED` + ticket issued; or the booking stays `PENDING_PAYMENT` when the gateway fails/cancels; or `PAYMENT_EXCEPTION` when money was captured but the seats are gone.
- **Acceptance:** AC-20..AC-26.

### UC-06 View booking / download ticket

- **Actor:** Passenger (own), Staff/Admin (any)
- **Rules:** other passengers receive `404` (not `403`) to avoid enumerating PNRs. Ticket endpoint returns a short-lived signed URL or streams the PDF; the PDF is regenerable, never stored as a mutable blob.

### UC-07 Cancel booking

- **Actor:** Passenger (own), Admin (any)
- **Rules:** allowed while `CONFIRMED` and `departureAt - now ≥ 24 h`. Releases seats (`BookingSeat.active = false`), sets `refundEligible` and `cancelledAt/cancelledBy`. Unpaid bookings are released without refund.
- **Acceptance:** AC-30..AC-33.

### UC-08 Verify ticket

- **Actor:** Staff, Admin, public verifier page
- **Trigger:** `GET /api/v1/tickets/verify?token=…`
- **Rules:** verify Ed25519 signature → check booking status and trip date → return passenger/seat summary. Invalid signature → `400 INVALID_TICKET`. Public response omits phone/email/ID number.

### UC-09 Admin catalogue management

- **Actor:** Admin; `counter_staff` for trains they created
- **Rules:** create/update stations, routes (+ordered stops), trains, coaches, seats, schedules, fares; publish/unpublish trips; every mutation audited. Deleting a referenced entity is forbidden (`409`), entities are soft-disabled (`active: false`). For trains, `counter_staff` may create a record and then read/update/soft-disable only where `createdBy` is their own user id; a foreign train returns `404`. Admins manage every train, including legacy rows with no creator. A train records origin, destination and total journey time (minutes) as a service summary until stations/routes/schedules exist (ADR-026).
- **Acceptance:** AC-40..AC-44.

### UC-10 Generate trips

- **Actor:** Admin, Scheduler
- **Trigger:** `POST /api/v1/admin/trips/generate { scheduleId, from, to }` or nightly job.
- **Rules:** idempotent per `(scheduleId, serviceDate)`; skips non-operating weekdays; skips dates with an existing trip; never generates in the past; horizon ≤ 60 days.
- **Acceptance:** AC-45..AC-47.

### UC-11 Cancel trip

- **Actor:** Admin
- **Rules:** requires reason; sets trip `CANCELLED`; cancels every `PENDING_PAYMENT`/`CONFIRMED` booking with `refundEligible = true`, `refundReason = TRIP_CANCELLED`; releases seats; writes audit entries; enqueues emails.

### UC-12 Manual refund

- **Actor:** Admin
- **Rules:** only for `CANCELLED` bookings with `refundEligible`; records amount (≤ the charged amount), method (`MANUAL` in v1; `GATEWAY` reserved), reference, note, actor; transitions booking to `REFUNDED`; irreversible without a second compensating entry.

## 5. Functional decomposition

| Module | Responsibilities | Owns data |
| --- | --- | --- |
| Catalog | Stations, routes, trains, coaches, seats, schedules | `stations`, `routes`, `trains`, `coaches`, `seats`, `schedules` |
| Inventory | Trips, seat availability, reservations | `trips`, `bookingseats` (read) |
| Booking | Booking lifecycle, passengers, PNR | `bookings`, `bookingseats` |
| Payments | Gateway init, validation, IPN, refunds | `payments`, `refunds` |
| Ticketing | Ticket payload, signature, PDF, verification | `tickets` |
| Identity | Session verification, role checks | Better Auth collections |
| Admin | Catalogue operations, oversight, audit | `auditlogs` |
| Platform | Errors, logging, idempotency, jobs, config | `idempotencykeys`, `jobleases` |

## 6. Detailed requirements

### 6.1 Search (FR-01..FR-04)

- `from` and `to` are station IDs; `date` is `YYYY-MM-DD` interpreted in `Asia/Dhaka`.
- A trip matches when both stations are on its route and `fromSeq < toSeq`.
- Remaining seats per class = total seats − active booking seats (pending or confirmed).
- Departure must be ≥ now + 30 min (booking cut-off).
- Results capped at 50 trips.

**Interim catalogue search (ADR-027), replacing the first two bullets until trips exist:**

- `from` and `to` are free-text station names of 2–60 characters, compared case-insensitively and exactly against `trains.fromStation` / `trains.toStation`; user input is escaped, never used as a regex.
- A train matches when it is `active` and `fromStation`, `toStation` and `durationMinutes` are all set. Legacy rows with a null route are excluded.
- `from` or `to` may be omitted; supplying only one searches that endpoint. Supplying the same station in both is `400 VALIDATION_ERROR`.
- `sort ∈ {duration, code}`, default `duration`. Results are capped at 50 trains.
- The response never contains creator, audit timestamps or inactive rows; fares, departure times and seats are explicitly not part of this contract.

### 6.2 Reservation (FR-10..FR-12)

- There is no pre-checkout lock. Selecting seats is client-side; the server creates reservations only when a booking is created.
- Hard invariant: partial unique index on `bookingseats (tripId, seatId) where active:true`. Insert conflicts abort the booking transaction and return `SEAT_UNAVAILABLE`.
- A booking reserves 1–6 seats for 10 minutes; expiry (`EXPIRED`) or cancellation deactivates the rows and frees the seats.
- The sweeper runs every 20 s; availability reads always derive from active rows, never from a cached counter.
- A conflict is detected before any payment, so the passenger is never charged for a seat they did not reserve.

### 6.3 Booking (FR-13..FR-19)

- `passengers[]` length must equal `seatIds.length`, each with a distinct seat; all seats belong to one coach class.
- A user may have at most 2 unpaid bookings and 10 seats across active (`PENDING_PAYMENT`/`CONFIRMED`) bookings; exceeding either limit returns `409 STATE_CONFLICT`.
- Contact email must be verified for the account? **No** — email verification is recommended but not required to book in v1 (assumption A11).
- `totalAmount` = Σ fare(segment, class) × seat count; stored as integer **poisha** to avoid floating point; displayed as BDT 2 decimals.
- PNR: 10 chars from an unambiguous alphabet (`23456789ABCDEFGHJKLMNPQRSTUVWXYZ`), generated with a CSPRNG, unique index; collision retried up to 3 times.
- Booking expiry: `expiresAt = createdAt + 10 min`. A sweeper transitions expired `PENDING_PAYMENT` → `EXPIRED` and deactivates seats.

### 6.4 Payment (FR-20..FR-25)

- One active `Payment` per booking; retries reuse it while `INITIATED` and unexpired, otherwise create a new `tranId`.
- `tranId` = `RX-{bookingId}-{attempt}` (≤ 30 chars, alphanumeric + dash).
- Amount sent to the gateway must equal the booking total; never accept a client amount.
- Confirmation requires: validation status `VALID`/`VALIDATED`, amount equal, currency `BDT`, `tranId` match, and booking still `PENDING_PAYMENT`.
- Idempotency: `Payment` transitions are conditional updates (`findOneAndUpdate` with expected status); duplicates become no-ops.
- Late success → `PAYMENT_EXCEPTION` + refund task; never confirm after `EXPIRED` or `CANCELLED`.

### 6.5 Tickets (FR-24..FR-26)

- Payload: `{ v: 1, kid, ticketId, bookingId, pnr, tripId, seatIds, issuedAt }`, Ed25519-signed, base64url.
- QR encodes `https://<web>/verify#<token>`; the token is opaque to users.
- PDF is generated on demand from booking data; a regenerated PDF is byte-different but semantically identical (no stored PDFs in v1).
- Verification never mutates state in v1 (no boarding marks).

## 7. Validation rules (normative)

| Field | Rule |
| --- | --- |
| `stationId` | 24-hex ObjectId, exists, `active` |
| `date` | `^\d{4}-\d{2}-\d{2}$`, today ≤ date ≤ today+30 |
| `seatIds` | 1–6 unique ObjectIds |
| `passengers[].name` | 2–80 chars, Unicode letters/spaces/`.`/`-` |
| `passengers[].age` | integer 1–120 |
| `passengers[].gender` | `MALE \| FEMALE \| OTHER` |
| `passengers[].idNumber` | optional, 4–30 alphanumeric |
| `contact.email` | RFC 5322, ≤ 254 chars, normalized lowercase |
| `contact.phone` | E.164 or BD local `01XXXXXXXXX`, normalized to `+8801XXXXXXXXX` |
| `reason` (cancel) | 3–280 chars |
| `Idempotency-Key` | 8–64 chars `[A-Za-z0-9_-]`; required on `POST /bookings` and refunds |
| `page.limit` | 1–50, default 20 |

All bodies are parsed with Zod schemas from the server-owned `contracts/` set (published to the client as a versioned artefact); unknown keys are stripped; invalid payloads fail with `400 VALIDATION_ERROR` listing `path` and `message`.

## 8. Error catalogue

| Code | HTTP | Meaning | Client action |
| --- | --- | --- | --- |
| `VALIDATION_ERROR` | 400 | Schema/query invalid | Fix input |
| `UNAUTHENTICATED` | 401 | No/invalid session | Sign in |
| `FORBIDDEN` | 403 | Role or ownership failure (non-secret resources) | Stop |
| `NOT_FOUND` | 404 | Missing or not owned | Navigate away |
| `SEAT_UNAVAILABLE` | 409 | Seat already reserved/booked | Refresh seat map |
| `STATE_CONFLICT` | 409 | Illegal transition (e.g. pay a cancelled booking) | Refresh booking |
| `BOOKING_EXPIRED` | 410 | Payment window closed | Start over |
| `IDEMPOTENCY_MISMATCH` | 422 | Same key, different body | New key |
| `RATE_LIMITED` | 429 | Too many requests | Back off (`Retry-After`) |
| `PAYMENT_DECLINED` | 402 | Gateway rejects initiation (risk/policy) | Retry/other method |
| `GATEWAY_UNAVAILABLE` | 502 | Gateway/validation unreachable | Retry safely; booking stays pending |
| `INTERNAL_ERROR` | 500 | Unhandled | Contact support with `requestId` |

## 9. Data requirements

- Monetary values: integer minor units (`amountPoisha`), BDT only.
- Timestamps: UTC (`Date`), rendered in `Asia/Dhaka`.
- PII: name, age, gender, optional ID number, email, phone. Retention: bookings 7 years (financial), PII minimized after 2 years (see `SECURITY.md`).
- Audit records are append-only and retained 2 years.
- Soft delete (`active`/`status`) for catalogue entities referenced by history.

## 10. External interfaces

| Interface | Direction | Contract |
| --- | --- | --- |
| SSLCommerz session API | outbound HTTPS | `POST` form-encoded, returns `GatewayPageURL` |
| SSLCommerz validation API | outbound HTTPS | `GET/POST` with `val_id`, returns status + amount |
| SSLCommerz IPN | inbound HTTPS POST | form-encoded; verified via validation API |
| Transactional email | outbound | provider HTTP API, retried |
| Google OAuth (optional) | inbound redirect | Better Auth provider |

## 11. Constraints

- Node.js LTS (22+), TypeScript strict, ESM.
- MongoDB 7+ **replica set** (transactions are required for booking creation and cancellation).
- Express 5, Next.js 16 (App Router, `proxy.ts` not used for authorization).
- Better Auth 1.7+ with `@better-auth/mongo-adapter` (native driver, not Mongoose).
- No payment card data touches the platform (hosted checkout only).
- Single region deployment; no active-active in v1.

## 12. Acceptance criteria (samples)

| ID | Criterion |
| --- | --- |
| AC-10 | 50 parallel booking requests for one seat yield exactly 1 success and 49 `409`, with no payment taken. |
| AC-14 | Booking creation is atomic: a forced seat insert failure leaves no booking, no reserved seat and no charge. |
| AC-20 | Confirming via a forged `success_url` query without a valid `val_id` never confirms a booking. |
| AC-22 | Two identical IPNs delivered 1 s apart create exactly one ticket and one confirmation event. |
| AC-30 | Cancelling 25 h before departure sets `refundEligible=true`; 23 h before sets `false`. |
| AC-45 | Running trip generation twice for the same schedule/date creates no duplicates. |
| AC-50 | Ticket signature verification with a tampered `seatIds` field fails. |

Full traceability and test procedures are in `TESTING.md`.
