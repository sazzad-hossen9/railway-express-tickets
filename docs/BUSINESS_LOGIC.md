# Business Logic — Railway Express

**Status:** Draft for approval · **Version:** 1.0 · **Date:** 2026-12-08
**Implements:** `PRD.md` §7, `SRS.md` §6 · **Data model:** `DATABASE_DESIGN.md`

---

## 1. Fare calculation

### 1.1 Inputs

- `routeId`, `fromSeq`, `toSeq`, `classCode`.
- Fare row `{routeId, fromSeq, toSeq, classCode, amountPoisha}`.

### 1.2 Rules

1. Fares are **per seat for the whole journey**, not per kilometre and not per stop.
2. The fare row for the exact ordered pair wins. There is no fallback to "nearest" or distance interpolation — a missing row makes the trip unbookable and blocks publishing (`FR-42`).
3. `amountPoisha` is an integer. Gateway minimum is 10.00 BDT; fares below 1000 poisha are rejected at catalogue time.
4. Booking total = `Σ fare(seat.classCode)` over selected seats (all seats share one class in v1).
5. The client may display a cached total, but `POST /bookings` recomputes from the fare table inside the transaction; a mismatch with a client-provided `expectedTotalPoisha` returns `409 STATE_CONFLICT` rather than silently charging a different price.

### 1.3 Worked example

Route `DHK-CTG` stops: `1 Dhaka (0 km)`, `2 Comilla (97 km)`, `3 Feni (150 km)`, `4 Chattogram (246 km)`.

| fromSeq | toSeq | AC_CHAIR | SNIGDHA |
| --- | --- | --- | --- |
| 1 | 4 | 125000 (1,250.00 BDT) | 80000 |
| 1 | 2 | 55000 | 35000 |
| 2 | 4 | 80000 | 50000 |

Two AC_CHAIR seats Dhaka→Chattogram = `2 × 125000 = 250000` poisha = 2,500.00 BDT. Display uses `Intl.NumberFormat('en-BD', {style:'currency', currency:'BDT'})`; storage never uses formatted strings.

## 2. Seat selection and reservation

Selecting seats is **client-side only**. Nothing is written to the database until checkout, so an abandoned tab consumes no inventory and there is no lock to extend or expire.

| Rule | Detail |
| --- | --- |
| Selection | 1–6 seats, one trip, one coach class; the client computes a provisional total from displayed fares |
| Reservation | Created atomically with the booking: `BookingSeat(active:true)` under the partial unique index `(tripId, seatId)` |
| Window | 10 minutes from booking creation to validated payment; server clock only (`clock` abstraction in tests) |
| All-or-nothing | A duplicate key aborts the transaction: no booking, no seat rows, no charge |
| Conflict timing | Detected at booking creation, **before** the gateway redirect; the passenger never pays for an unavailable seat |
| Release | Expiry (`EXPIRED`), cancellation, refund or trip cancellation sets `active:false` in the same transaction as the status change |
| Abuse limits | Max 2 unpaid bookings and 10 seats across active bookings per user (`BR-09`) |

The only inventory invariant is the partial unique index. If pre-checkout holds return later (ADR-020), they must be a separate collection; do not add counters.

## 3. Booking lifecycle

```mermaid
stateDiagram-v2
  [*] --> PENDING_PAYMENT: create from selected seats
  PENDING_PAYMENT --> CONFIRMED: payment validated
  PENDING_PAYMENT --> EXPIRED: 10m elapsed (sweeper)
  PENDING_PAYMENT --> CANCELLED: user abandons explicitly
  PENDING_PAYMENT --> PAYMENT_EXCEPTION: late successful payment
  CONFIRMED --> CANCELLED: user/admin cancel
  CONFIRMED --> REFUNDED: refund completed
  CANCELLED --> REFUNDED: refund completed
  PAYMENT_EXCEPTION --> REFUNDED: exception refund
  EXPIRED --> [*]
  REFUNDED --> [*]
```

### Transition table

| From | Event | Guard | To | Side effects |
| --- | --- | --- | --- | --- |
| — | create | seats available + trip bookable + limits | `PENDING_PAYMENT` | insert `BookingSeat(active:true)`, `expiresAt=+10m`, audit |
| `PENDING_PAYMENT` | payment validated | gateway `VALID/VALIDATED`, exact amount/currency/tranId | `CONFIRMED` | ticket issued, email queued, audit |
| `PENDING_PAYMENT` | payment failed | gateway `FAILED/CANCELLED/UNATTEMPTED` | unchanged or `CANCELLED` if user aborts | payment row updated |
| `PENDING_PAYMENT` | user cancels / abandons | — | `CANCELLED` | seats released, no refund |
| `PENDING_PAYMENT` | window elapsed | `now > expiresAt` | `EXPIRED` | seats released, audit, no email |
| `PENDING_PAYMENT` | late success | gateway success, booking no longer payable | `PAYMENT_EXCEPTION` | refund task, alert, email support |
| `CONFIRMED` | user cancel | `departureAt - now ≥ 24h` | `CANCELLED` | seats released, `refundEligible=true` |
| `CONFIRMED` | user cancel (late) | `< 24h` | `CANCELLED` | seats released, `refundEligible=false` |
| `CONFIRMED` | trip cancelled | admin action | `CANCELLED` | `refundEligible=true`, reason `TRIP_CANCELLED` |
| `CANCELLED` | refund completed | admin records refund | `REFUNDED` | refund row, audit, email |
| `EXPIRED` | payment validated | — | `PAYMENT_EXCEPTION` | refund task |

Invariants:
- A booking never returns from `EXPIRED`/`CANCELLED` to `CONFIRMED`.
- `PENDING_PAYMENT → CONFIRMED` is a single conditional update guarded on `status` and `expiresAt`; two concurrent validations can only produce one winner.
- Every transition writes an audit entry with `requestId`.

## 4. PNR and ticket numbers

- Alphabet: `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` (no `0/O/1/I`).
- PNR: 10 chars, `crypto.randomInt` per char, generated server-side.
- Collision handling: insert; on duplicate key retry up to 3 times, then `500` with reference.
- Ticket number: `TKT-` + 12 chars from the same alphabet, unique index.
- PNR is never reused, never contains user data, and is safe to show in URLs.

## 5. Concurrency scenarios (normative)

| # | Scenario | Expected outcome |
| --- | --- | --- |
| C1 | Two users select the same seat simultaneously | Both see `AVAILABLE` (selection is client-side); the first booking wins `201`, the second gets `409` and pays nothing |
| C2 | User double-clicks checkout with the same `Idempotency-Key` | One booking; the second request replays the stored response |
| C3 | Same user submits two bookings for the same seat with different keys | Transaction + partial unique index: one booking, one `409` |
| C4 | Seat taken between selection and submit | `409 SEAT_UNAVAILABLE` before payment; seat map refresh; nothing reserved |
| C5 | Payment IPN and redirect arrive together | Both call the same `confirmPayment`; conditional update makes one a no-op; one ticket |
| C6 | Payment succeeds 2 s after the sweeper expired the booking | `PAYMENT_EXCEPTION` + refund task; never `CONFIRMED` |
| C7 | Cancellation and payment confirmation race | Conditional update on `status`; exactly one wins. If cancel wins, payment becomes an exception/refund |
| C8 | Cancelling the same booking twice | Second returns `409 STATE_CONFLICT` (or `200` with current state if idempotent key reused) |
| C9 | Trip cancelled while a booking is pending payment | Booking becomes `CANCELLED` (`TRIP_CANCELLED`), no charge; late payment → exception |
| C10 | Two sweepers run (replica overlap) | Lease + conditional updates; each booking expires once; audit written once per change |
| C11 | Seat released by cancellation and rebooked instantly | Old `bookingseats` row is `active:false` before the new insert commits; partial index allows the new one |

## 6. Payment logic (SSLCommerz V4)

### 6.1 Initiation

Mandatory fields sent server-side (form-encoded):

```
store_id, store_passwd, total_amount (BDT 2dp), currency=BDT,
tran_id (≤30), product_category, product_name, product_profile=travel-vertical,
cus_name, cus_email, cus_add1, cus_city, cus_postcode, cus_country, cus_phone,
shipping_method=NO, num_of_item, weight_of_items=0,
success_url, fail_url, cancel_url, ipn_url,
value_a=bookingId, value_b=paymentId
```

Rules:
- `total_amount` is `(amountPoisha / 100).toFixed(2)`, must be 10.00–500,000.00 BDT.
- `tran_id` format `RX-{bookingId}-{attempt}` truncated to 30 chars, alphanumeric/dash/underscore only.
- Persist `Payment(INITIATED, tranId)` **before** calling the gateway; if the gateway call fails, mark `FAILED` and allow a new attempt.
- Never send `value_*` fields as trusted data — they are only hints; the `tran_id` is the lookup key.
- Timeout 15 s to the gateway; retry only on connection errors with the same `tran_id`.

### 6.2 Callback handling

`POST /payments/callback/:kind` where `kind ∈ {success, fail, cancel}` and `POST /payments/ipn` share one handler (paths are outside `/api/v1` because the gateway contract fixes them):

1. Parse `application/x-www-form-urlencoded`. Reject malformed or oversized bodies.
2. Look up `Payment` by `tran_id`. Unknown → `200` (do not leak), log warning.
3. **Signature check (fail closed):** if `verify_sign`/`verify_key` present, recompute MD5 per SSLCommerz's algorithm; mismatch → `400`, alert.
4. **Validation call:** `GET {validator}/validationserverAPI.php?val_id=…&store_id=…&store_passwd=…&format=json&v=1`. Treat network failure as retryable (`502`), never as success.
5. Accept only if:
   - `status ∈ {VALID, VALIDATED}`,
   - returned `tran_id` equals ours,
   - returned amount equals `amountPoisha/100` **exactly** (compare integer poisha after parsing; do not copy the PHP example's 1-BDT tolerance),
   - returned currency is `BDT`,
   - `store_id` is ours.
6. If `risk_level == 1`, do not auto-confirm; mark `PAYMENT_EXCEPTION` for manual review.
7. Run the confirm transaction (payment → `SUCCESS`, booking → `CONFIRMED`, ticket insert) guarded on `PENDING_PAYMENT`.
8. Respond `200 OK` with plain text `OK` for IPN; redirect the browser to `/account/bookings/{id}?payment=success`.

### 6.3 Status mapping

| Gateway status | Payment | Booking |
| --- | --- | --- |
| `VALID` / `VALIDATED` | `SUCCESS` | `CONFIRMED` (if payable) |
| `FAILED` | `FAILED` | stays `PENDING_PAYMENT` until expiry |
| `CANCELLED` | `CANCELLED` | stays pending; user may retry |
| `UNATTEMPTED` | `FAILED` | stays pending |
| `EXPIRED` | `EXPIRED` | stays pending; allowed to expire |
| `INVALID_TRANSACTION` | unchanged | alert; investigate |
| validation unreachable | unchanged | retry via IPN/reconciler |

### 6.4 Reconciliation

Every 5 minutes, payments stuck in `INITIATED`/`PENDING` longer than 20 minutes are queried via `merchantTransIDvalidationAPI.php` (query by `tran_id`). Outcomes are fed through the same idempotent confirmation path. Payments with no gateway record after the booking window are marked `EXPIRED`.

## 7. Cancellation and refunds

| Case | Refund eligible | Amount | Executor |
| --- | --- | --- | --- |
| Passenger cancels ≥ 24 h before departure | Yes | 100% of the charged amount (`payment.amountPoisha`); `store_amount` is recorded for reconciliation only | Admin (gateway) or manual |
| Passenger cancels < 24 h | No | 0 | — |
| Operator cancels trip | Yes | 100% | Admin |
| Payment exception (charged, no seat) | Yes | 100% | Admin |
| Duplicate charge | Yes | Duplicate amount | Admin |
| Gateway fee deduction | Policy decision (open question) | — | — |

Rules:
- Cancelling releases seats **before** the refund is processed; seats must not wait for money.
- Refund amount is capped at `payment.amountPoisha` (the charged amount); `store_amount` is stored for reconciliation and never used to reduce or increase the refund silently.
- A refund requires a unique `refundTransId` (`RF-{bookingId}-{n}`), recorded before calling the gateway so retries are safe.
- Gateway refunds require the server's public IP to be allowlisted with SSLCommerz; if that is not possible, use `MANUAL` and record the bank reference.
- Refunds are **manual in v1**: the admin console records the action; automated gateway calls are feature-flagged off until Phase 2 acceptance.
- Reversing a completed refund requires a new negative adjustment record; rows are never edited.
- On a full refund the payment becomes `REFUNDED`; a partial refund sets `PARTIALLY_REFUNDED`. Gateway status codes are stored verbatim for reconciliation.

## 8. Ticket generation and verification

### 8.1 Payload

Canonical JSON (keys sorted, no whitespace):

```json
{
  "v": 1,
  "kid": "t1",
  "ticketId": "665f...",
  "bookingId": "665e...",
  "pnr": "7K4M2P9XQZ",
  "tripId": "665d...",
  "seatIds": ["665c...", "665b..."],
  "issuedAt": "2026-12-08T10:15:00.000Z"
}
```

`signature = base64url(Ed25519.sign(sha256(canonicalJson)))` using `TICKET_SIGNING_PRIVATE_KEY`. `token = base64url(payloadJson) + "." + signature`.

### 8.2 QR content

`https://app.example.com/verify#<token>` — fragment, so the token never appears in server logs or Referer headers.

### 8.3 Verification algorithm

1. Split token on `.`; decode payload; reject if `v ≠ 1` or fields missing.
2. Verify signature with the public key selected by `kid` (constant-time library call). Fail → `INVALID_TICKET`.
3. Load ticket/booking; require `revokedAt` null and booking status `CONFIRMED` (or `CANCELLED` to show "cancelled" explicitly, not "invalid").
4. Require trip `serviceDate` within [-1, +1] day of the verification date; otherwise return `OUT_OF_WINDOW` with details (staff can still inspect).
5. Return public view: PNR, passenger names, seat labels, trip summary. Never return phone, email, ID number, or payment data.
6. v1 is read-only: no boarding marks, no state change. Repeated scans return the same result.

### 8.4 PDF

- Generated on demand (pdf-lib or equivalent), containing PNR, trip, passengers, seats, fare paid, QR, and a "non-transferable" notice.
- Response headers: `Content-Type: application/pdf`, `Content-Disposition: attachment; filename="ticket-{pnr}.pdf"`, `Cache-Control: private, no-store`.
- Generation is deterministic in content, not in bytes; no PDF is stored.

## 9. Trip and schedule logic

- Trip generation is idempotent on `(scheduleId, serviceDate)`.
- `departureAt` = service date at `departureTime` in `Asia/Dhaka`, converted to UTC; `arrivalAt` = departure + route `arrivalOffsetMin`.
- Booking cut-off: a trip is bookable until 30 minutes before `departureAt`; afterwards search hides it and new bookings return `409 STATE_CONFLICT`.
- Trip status transitions: `SCHEDULED → DEPARTED → COMPLETED` by the job; `SCHEDULED → CANCELLED` by an admin only.
- Cancelling a trip processes bookings in chunks of 200 inside separate transactions; the trip is marked `CANCELLED` **first** (so no new bookings can be created), then bookings are cancelled. If the job crashes, re-running resumes from `PENDING_PAYMENT`/`CONFIRMED` bookings.

## 10. Time rules

- Storage: UTC `Date` for instants; `serviceDate` as a Dhaka date string.
- Policy: all cut-offs (24 h cancellation, 30 min booking cut-off, 10 min payment window) are computed on the server with a single `clock.now()` source.
- Bangladesh has no DST; still, time zone handling goes through `Asia/Dhaka` explicitly (`date-fns-tz` or `Temporal`), never `new Date('YYYY-MM-DD')` (which parses as UTC and shifts the day).
- Display: client renders in `Asia/Dhaka` with the user's locale; the API returns ISO instants plus `serviceDate`.

## 11. Edge cases

| Case | Behaviour |
| --- | --- |
| Passenger closes the tab after paying | IPN confirms; booking appears in "My bookings"; email sent |
| IPN never arrives | Reconciler queries the gateway; success still confirms |
| Redirect arrives before IPN | Same handler; redirect path confirms, IPN becomes a no-op |
| Gateway returns `VALIDATED` twice | Second is a no-op; no second ticket |
| Amount mismatch | Do **not** confirm; mark exception; alert; refund manually |
| Currency mismatch | Same as amount mismatch |
| Booking paid twice (two attempts succeeded) | First confirmation wins; second becomes `PAYMENT_EXCEPTION` and refundable |
| User has an expired booking and pays via an old gateway page | Booking is `EXPIRED`; gateway success → exception + refund |
| Trip cancelled while user is on the payment page | Payment attempt returns `409 STATE_CONFLICT`; gateway page may still capture → exception + refund |
| Seat map stale (seat just taken) | Booking creation returns `409`; UI refreshes and highlights the seat; no charge |
| Season clock changes on the server | All windows are TTL from server time; no user-controlled time |
| Admin edits a fare after booking | Booking keeps its fare snapshot; new bookings use the new fare |
| Admin deactivates a coach with future bookings | Forbidden while future confirmed bookings exist (`409`), else soft-disable |
| Duplicate passenger ID numbers | Allowed by the system; operator policy may reject at the gate |
| Same passenger name on different seats | Allowed |
| 6 seats across two classes | Rejected (`VALIDATION_ERROR`): one class per booking |

## 12. Limits and quotas

| Limit | Value | Enforced |
| --- | --- | --- |
| Seats per booking | 6 | Request validation |
| Seats across active bookings per user | 10 | Sum before booking creation |
| Unpaid bookings per user | 2 | Count before create |
| Payment window | 10 min | `expiresAt` |
| Search results | 50 trips | Query `limit` |
| Refund per booking | ≤ captured amount | Service check |
| Admin bulk cancel | 200 bookings/txn | Chunking |

## 13. Audit events (minimum)

`booking.create`, `booking.confirm`, `booking.expire`, `booking.cancel`, `booking.exception`, `payment.initiate`, `payment.callback`, `payment.validate`, `payment.success`, `payment.fail`, `refund.create`, `refund.complete`, `trip.generate`, `trip.cancel`, `catalogue.*` (create/update/deactivate), `auth.role.change`.

Each event stores actor, entity, before/after (redacted), request ID, and timestamp. Audit writes happen in the same transaction as the state change where possible, otherwise immediately after with a retry outbox.
