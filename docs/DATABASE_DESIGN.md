# Database Design — Railway Express

**Status:** Draft for approval · **Version:** 1.0 · **Date:** 2026-12-08
**Engine:** MongoDB 7+ (replica set) · **ODM:** Mongoose 8 · **Database:** `railway_express`

---

## 1. Design principles

1. **The database owns booking correctness.** Unique indexes — not application checks — prevent a seat from being sold twice.
2. **Derive availability.** No per-trip seat rows and no counters. A seat is free when it has no active `BookingSeat`; a booking's seats are active from creation until payment expiry, cancellation or refund.
3. **Money is integer.** All amounts are `amountPoisha` (`1 BDT = 100 poisha`). No `Decimal128`, no floats, no strings in storage.
4. **Immutable financial records.** `Payment`, `Refund`, `Ticket`, `AuditLog` are append-only; corrections are new records.
5. **Snapshots beat joins for history.** A booking stores the fare, station names and trip times it was sold with, so later catalogue edits never rewrite history.
6. **UTC everywhere.** `serviceDate` is the only date-only field and is a `YYYY-MM-DD` string in `Asia/Dhaka` semantics.

## 2. Entity relationship overview

```mermaid
erDiagram
  STATION ||--o{ ROUTE_STOP : "appears in"
  ROUTE ||--|{ ROUTE_STOP : has
  TRAIN ||--o{ COACH : has
  COACH ||--|{ SEAT : contains
  ROUTE ||--o{ SCHEDULE : "served by"
  TRAIN ||--o{ SCHEDULE : runs
  SCHEDULE ||--o{ TRIP : generates
  ROUTE ||--o{ TRIP : follows
  TRIP ||--o{ BOOKING_SEAT : "reserved on"
  BOOKING ||--|{ BOOKING_SEAT : holds
  BOOKING ||--o{ PASSENGER : contains
  BOOKING ||--o{ PAYMENT : "paid by"
  PAYMENT ||--o{ REFUND : "refunded by"
  BOOKING ||--o| TICKET : issues
  USER ||--o{ BOOKING : places
```

`USER`/`SESSION`/`ACCOUNT` are Better Auth collections (native driver), documented in §5.

## 3. Collections

Notation: `?` optional, `→` reference by ObjectId, `⧗` TTL index, `★` unique index.

### 3.1 `stations`

| Field | Type | Constraints |
| --- | --- | --- |
| `_id` | ObjectId | |
| `code` | string | ★ uppercase, 2–8, immutable |
| `name` | string | 2–80 |
| `nameBn` | string? | 2–80 |
| `city` | string | 2–60 |
| `active` | boolean | default `true` |
| `createdAt`/`updatedAt` | Date | |

Indexes: `{code:1}` unique; `{name:1}`; `{city:1, active:1}`.

### 3.2 `routes` + embedded `stops`

```ts
Route {
  _id, code: string, name: string, active: boolean,
  stops: [{ stationId, seq: number, distanceKm: number,
            arrivalOffsetMin: number, departureOffsetMin: number }],
  createdAt, updatedAt
}
```

Rules: `seq` starts at 1 and is contiguous; `distanceKm` strictly increases; offsets are minutes from route origin; at least 2 stops.

Indexes: `{code:1}` unique; `{'stops.stationId':1}`; `{active:1}`.

Stops are embedded because they are always read with the route and never queried independently.

### 3.3 `coachclasses`

| Field | Type | Notes |
| --- | --- | --- |
| `code` | string | ★ `AC_CHAIR`, `SNIGDHA`, `SHOVAN` |
| `name` | string | display |
| `displayOrder` | number | |
| `active` | boolean | |

### 3.4 `trains`

| Field | Type | Notes |
| --- | --- | --- |
| `code` | string | ★ unique, stored uppercase, at most 10 chars, e.g. `701` |
| `name` | string | display name, 2–80 chars |
| `fromStation` | string? | origin station name, 2–60 chars; null only on legacy rows (ADR-026) |
| `toStation` | string? | destination station name, 2–60 chars, different from `fromStation`; null only on legacy rows |
| `durationMinutes` | number? | total journey time in whole minutes, 1–2880 (48 h); null only on legacy rows |
| `active` | boolean | soft-disable flag; never delete while a trip or booking references it |
| `createdBy` | → User? | creator; null only on legacy rows written before ownership was tracked |
| `createdByName` / `createdByEmail` / `createdByRole` | string? | creator snapshot, so listing trains never joins the auth collections |
| `updatedBy` | → User? | last editor |
| `updatedByName` | string? | last editor snapshot |
| `createdAt` / `updatedAt` | Date | Mongoose timestamps; legacy rows are backfilled from the ObjectId timestamp |

Rules: `code` is globally unique and case-insensitive because it is stored uppercase. `counter_staff` may create a train and then read, update or soft-disable only rows whose `createdBy` is their own user id; a train outside that scope answers `404`. `admin` manages every train. Creator and editor fields are always written by the server from the verified session, never accepted from the request body.

`fromStation`, `toStation` and `durationMinutes` are a service summary captured on the train while Stations/Routes/Schedules do not exist (ADR-026). New trains require all three; legacy rows may keep null until an operator or admin edits them. When routes and schedules ship, these fields move behind a route reference and this summary is kept only for display.

Indexes: `{code:1}` unique; `{createdBy:1, createdAt:-1}`; `{active:1}`.

The ownership amendment to ADR-017 is recorded in ADR-025, the service-summary decision in ADR-026, with the wire contract in `API_SPECIFICATION.md` §4.9.

### 3.5 `coaches` and `seats`

```ts
Coach { _id, trainId, code, classCode, seatCount, layout: { rows, columns }, active }
Seat  { _id, trainId, coachId, coachCode, classCode, label, row, column, active }
```

Rules: `seatCount` must equal generated seats; `label` unique per coach (`A1-12A`); seat generation is idempotent (`bulkWrite` upsert by `{coachId,label}`). Seats are never deleted while referenced; `active:false` instead.

Indexes: `coaches` `{trainId:1, code:1}` unique; `seats` `{coachId:1, label:1}` unique, `{trainId:1, classCode:1, active:1}`.

### 3.6 `schedules`

| Field | Type | Notes |
| --- | --- | --- |
| `routeId` | → Route | required |
| `trainId` | → Train | required |
| `departureTime` | string | `HH:mm` in Asia/Dhaka |
| `operatingDays` | number[] | 0=Sun … 6=Sat |
| `active` | boolean | |
| `validFrom` / `validTo` | Date? | publication window |

Indexes: `{routeId:1, trainId:1, departureTime:1}` unique.

### 3.7 `trips`

```ts
Trip {
  _id, scheduleId, routeId, trainId,
  serviceDate: string,            // "YYYY-MM-DD", Asia/Dhaka
  departureAt: Date, arrivalAt: Date,   // UTC instants
  status: 'SCHEDULED'|'DEPARTED'|'CANCELLED'|'COMPLETED',
  cancellationReason?: string,
  cancelledAt?: Date, cancelledBy?: ObjectId,
  createdAt, updatedAt
}
```

Rules: `departureAt` derived from `serviceDate` + schedule time + route offsets; `{scheduleId, serviceDate}` unique makes trip generation idempotent.

**Implemented now (ADR-028, provisional):** `schedules` and `routes` do not exist, so a trip is keyed by the train instead: `{trainId, trainCode, trainName, fromStation, toStation, durationMinutes, serviceDate, departureAt, arrivalAt, status}`. The train summary is snapshotted so a later train edit cannot rewrite a sold journey. A trip is created lazily on the first read of `(trainId, serviceDate)`, departure is 08:00 Asia/Dhaka and `arrivalAt = departureAt + durationMinutes`. Indexes are `{trainId:1, serviceDate:1}` ★ `uniq_train_service`, `{departureAt:1, status:1}` and `{status:1, serviceDate:1}`. Seat inventory and fares are **not** stored per trip; they are derived (see §3.9).

### 3.8 `fares`

| Field | Type | Notes |
| --- | --- | --- |
| `routeId` | → Route | |
| `fromSeq` / `toSeq` | number | ordered pair |
| `classCode` | string | |
| `amountPoisha` | number | integer ≥ 1000 (gateway minimum 10 BDT) |
| `active` | boolean | |

Indexes: `{routeId:1, fromSeq:1, toSeq:1, classCode:1}` ★. Fare edits do not affect existing bookings (amount snapshot).

### 3.9 Seat availability (no dedicated collection)

There is no seat-lock collection in v1. A seat is `AVAILABLE` when no active `BookingSeat` references it, `RESERVED` when the owning booking is `PENDING_PAYMENT`, and `BOOKED` when the booking is `CONFIRMED`.

Deferring pre-checkout holds (ADR-020) removes an entire collection, its TTL index and its expiry job. The `BookingSeat` partial unique index remains the single source of truth. If holds return, they must be a separate collection with `{tripId, seatId}` unique — never a counter.

**Provisional inventory (ADR-028):** until `coaches`, `seats` and `fares` exist, the set of sellable seats is derived per trip by `trip.layout.ts` — `AC_CHAIR` 1 coach × 10 rows × 4 columns, `SNIGDHA` 2 × 10 × 4, `SHOVAN` 2 × 12 × 4. A seat id is `sha256("{tripId}:{classCode}:{coachCode}:{label}")` sliced to 24 hex characters; the coach-qualified label on bookings is `${coachCode}-${label}` (e.g. `S1-1A`). Fares are `max(1000, round(durationMinutes × rate / 100) × 100)` poisha per class (320 / 225 / 100 per minute). No seat row is written until it is held: `bookingseats` stays the only per-seat record, so "no active row" still means "free".

### 3.10 `bookings`

```ts
Booking {
  _id, pnr: string, userId,
  tripId, routeId, classCode,
  fromSeq, toSeq, fromStationId, toStationId,
  departureAt: Date, arrivalAt: Date,
  tripSnapshot: { trainCode, trainName, fromName, toName, serviceDate },
  passengers: [{ name, age, gender, idNumber?, seatId, seatLabel, farePoisha }],
  seatCount: number,
  totalAmountPoisha: number,
  status: 'PENDING_PAYMENT'|'CONFIRMED'|'PAYMENT_EXCEPTION'|'EXPIRED'|'CANCELLED'|'REFUNDED',
  expiresAt: Date,                  // payment window end
  confirmedAt?: Date,
  cancelledAt?: Date, cancelledBy?: ObjectId, cancellationReason?: string,
  refundEligible: boolean,          // default false
  refundReason?: 'PASSENGER_CANCEL'|'TRIP_CANCELLED'|'PAYMENT_EXCEPTION',
  contact: { email, phone },
  schemaVersion: number,            // default 1
  createdAt, updatedAt
}
```

Indexes:
- `{pnr:1}` ★
- `{userId:1, createdAt:-1}`
- `{status:1, expiresAt:1}` — sweeper scans `PENDING_PAYMENT` past `expiresAt`
- `{tripId:1, status:1}`
- `{contact.email:1, createdAt:-1}` (normalized lowercase)
- `{refundEligible:1, refundReason:1, cancelledAt:-1}` — refund queue
- partial `{status:1}` where `status='PAYMENT_EXCEPTION'` — exception console

**Implemented now (ADR-028):** `bookings` stores everything in the block above except `routeId`, `fromSeq`, `toSeq`, `fromStationId`, `toStationId` and the duplicated `departureAt`/`arrivalAt` (they live in `tripSnapshot`), plus `idempotencyKey` and `idempotencyFingerprint` (a SHA-256 of the request body, sorted by seat id). Created indexes: `{pnr:1}` ★ `uniq_pnr`, `{userId:1, createdAt:-1}`, `{userId:1, idempotencyKey:1}` ★ `uniq_user_idempotency`, `{status:1, expiresAt:1}`, `{tripId:1, status:1}`, `{contact.email:1, createdAt:-1}`. The refund-queue and `PAYMENT_EXCEPTION` indexes are deferred to the payment phase. Pending bookings expire lazily: every read releases rows whose `expiresAt` has passed. Payment is not implemented, so `CONFIRMED`, `PAYMENT_EXCEPTION` and `REFUNDED` are still unreachable states.

### 3.11 `bookingseats`

```ts
BookingSeat {
  _id, tripId, seatId, bookingId, userId,
  classCode, seatLabel,
  active: boolean,                  // false when cancelled/expired
  releasedAt?: Date,
  createdAt, updatedAt
}
```

Indexes:
- `{tripId:1, seatId:1}` **partial unique where `active:true`** ★ — final double-booking guarantee.
- `{bookingId:1}`; `{tripId:1, active:1}`; `{seatId:1, createdAt:-1}`.

Partial (not plain) unique because released rows are kept for audit.

**Implemented now (ADR-028):** rows also store `coachCode` and a coach-qualified `seatLabel` (`S1-1A`), because the derived layout has no `seats` collection to join. `active:false` plus `releasedAt` marks a released seat; rows are updated, never deleted, so the index history is auditable. Indexes match the block above.

### 3.12 `payments`

```ts
Payment {
  _id, bookingId, userId,
  tranId: string,                   // ≤30 chars, unique
  attempt: number,
  amountPoisha: number, currency: 'BDT',
  status: 'INITIATED'|'PENDING'|'SUCCESS'|'FAILED'|'CANCELLED'|'EXPIRED'|'EXCEPTION'|'REFUNDED'|'PARTIALLY_REFUNDED',
  gatewayUrl?: string,
  sessionKey?: string,
  valId?: string,
  bankTranId?: string,
  cardType?: string,
  storeAmountPoisha?: number,
  gatewayStatus?: string,           // raw status
  riskLevel?: number,
  failureReason?: string,
  rawCallback?: Record<string, unknown>,   // redacted, size-capped
  validatedAt?: Date, paidAt?: Date,
  createdAt, updatedAt
}
```

Indexes: `{tranId:1}` ★; `{bookingId:1, createdAt:-1}`; `{status:1, createdAt:1}` (reconciler); `{valId:1}` sparse unique (dedupe validation re-plays).

> `rawCallback` is capped at 8 KB and strips card fields (`card_no`, `card_issuer*`) before storage. Card data never persists.

### 3.13 `refunds`

| Field | Type | Notes |
| --- | --- | --- |
| `bookingId` / `paymentId` | → | required |
| `amountPoisha` | number | ≤ captured amount |
| `reason` | enum | `PASSENGER_CANCEL`, `TRIP_CANCELLED`, `PAYMENT_EXCEPTION`, `GOODWILL` |
| `method` | enum | `GATEWAY`, `MANUAL` |
| `refundTransId` | string | ★ idempotency key for gateway refunds |
| `refundRefId` | string? | gateway reference |
| `status` | enum | `PENDING`, `PROCESSING`, `COMPLETED`, `FAILED` |
| `processedBy` | → User | admin |
| `note` | string? | ≤ 280 |
| `createdAt` / `completedAt` | Date | |

Indexes: `{bookingId:1}`; `{paymentId:1}`; `{refundTransId:1}` ★; `{status:1, createdAt:1}`.

### 3.14 `tickets`

```ts
Ticket {
  _id, ticketNumber: string, bookingId, pnr,
  tripId, seatIds: ObjectId[],
  payloadVersion: 1,
  kid: string,                      // signing key id, enables rotation
  signature: string,                // base64url Ed25519 over canonical payload
  issuedAt: Date,
  revokedAt?: Date, revokeReason?: string
}
```

Indexes: `{bookingId:1}` ★ (one ticket per booking), `{ticketNumber:1}` ★, `{pnr:1}`.

The signature is stored for audit, but verification recomputes it from data — a tampered DB row cannot forge a valid signature without the private key.

### 3.15 `idempotencykeys`

| Field | Type | Notes |
| --- | --- | --- |
| `key` | string | client-supplied |
| `userId` | → User | |
| `route` | string | method + path template |
| `requestHash` | string | SHA-256 of canonical body |
| `status` | `IN_PROGRESS` \| `COMPLETED` | |
| `responseStatus` | number? | |
| `responseBody` | object? | ≤ 16 KB |
| `expiresAt` | Date | now + 24 h ⧗ |

Index: `{userId:1, key:1, route:1}` ★; `{expiresAt:1}` TTL 0.

### 3.16 `auditlogs`

| Field | Type | Notes |
| --- | --- | --- |
| `actorId` | → User? | null for system |
| `actorRole` | string | |
| `action` | string | `booking.confirm`, `trip.cancel`, … |
| `entityType` / `entityId` | string / ObjectId | |
| `before` / `after` | object? | redacted diffs |
| `requestId` | string | |
| `ipHash` | string? | HMAC of IP, never raw |
| `at` | Date | |

Indexes: `{entityType:1, entityId:1, at:-1}`; `{actorId:1, at:-1}`; `{action:1, at:-1}`. TTL: 2 years (`expireAfterSeconds` on `at`).

### 3.17 `emailoutbox`

| Field | Type | Notes |
| --- | --- | --- |
| `to` | string | |
| `template` | enum | `BOOKING_CONFIRMED`, `BOOKING_CANCELLED`, `TRIP_CANCELLED`, `REFUND_COMPLETED` |
| `payload` | object | no ticket binary, only booking id |
| `status` | `PENDING` \| `SENT` \| `FAILED` | |
| `attempts` | number | |
| `nextAttemptAt` | Date | |
| `providerMessageId` | string? | |
| `createdAt` / `sentAt` | Date | |

Indexes: `{status:1, nextAttemptAt:1}`; `{createdAt:-1}`.

### 3.18 `jobleases`

| Field | Type | Notes |
| --- | --- | --- |
| `name` | string | ★ `expiry-sweeper` |
| `leaseUntil` | Date | |
| `lastRunAt` | Date | |
| `lastResult` | object? | counts, duration |

`findOneAndUpdate({name, leaseUntil: {$lt: now}}, {$set:{leaseUntil: now+60s}})`. Prevents duplicated job side effects across API replicas.

## 4. Index summary (critical path)

| Invariant | Index | Failure mode prevented |
| --- | --- | --- |
| One active reservation per seat | `bookingseats {tripId,seatId}` partial unique `active:true` | Double booking, including during payment |
| One trip per schedule/date | `trips {scheduleId,serviceDate}` unique | Duplicate trip generation |
| One trip per train/date (ADR-028) | `trips {trainId,serviceDate}` unique | Duplicate trips from the lazy upsert |
| One payment per tran_id | `payments {tranId}` unique | Duplicate gateway orders |
| One ticket per booking | `tickets {bookingId}` unique | Double ticket issuance |
| Unique PNR | `bookings {pnr}` unique | Reference collisions |
| Idempotent mutation | `idempotencykeys {userId,key,route}` unique | Double booking on retry |
| Idempotent booking create (ADR-028) | `bookings {userId,idempotencyKey}` unique | Double booking on a retried create |

## 5. Authentication collections (Better Auth)

Better Auth uses the **native MongoDB driver**; Mongoose is not supported by `@better-auth/mongo-adapter`. The single auth instance runs **inside the Express server** (ADR-024) and opens its own `MongoClient`. It shares the database but not the Mongoose connection. The client has no driver, no database URI and no auth secret.

| Collection | Purpose | Notes |
| --- | --- | --- |
| `user` | identity | adds `role` from the admin plugin (`passenger\|counter_staff\|admin`), `phoneNumber?`, `banned?` |
| `session` | server sessions | index on `userId`, `expiresAt` TTL managed by the adapter |
| `account` | credentials + OAuth | password hash lives here, never on `user` |
| `verification` | email verification / reset tokens | short TTL |
| `rateLimit` | Better Auth rate limiting | only if `storage: "database"` |

Rules:
- Two drivers, one database, one owner: Mongoose for domain collections, native client for auth collections. Never mix an auth call and a domain write in one transaction; provisioning creates the auth user, then writes the domain audit/profile, and compensates on failure.
- The domain `bookings.userId` references Better Auth's user ID. The adapter's ID representation (`ObjectId` vs hex string) must be confirmed against the installed version (`OD-2`); pick one representation, document it, and convert only at the boundary. Do not mix types across collections.
- Never join across adapters in the request path; copy the minimal contact data into the booking.
- `role` is assigned server-side and can only be changed through the admin plugin or a seed script; it is never accepted from client input.
- Passengers cannot sign up as staff/admin; staff accounts are created by an admin (`auth.api.createUser`).
- Auth indexes are owned by Better Auth or by an explicit migration/startup step (`OD-3`), not by Mongoose. Production keeps `autoIndex: false` for domain models.

## 6. Transactions

| Operation | Transaction scope | Contention |
| --- | --- | --- |
| Create booking | availability check + booking insert + bookingseats insert | Per seat set; retried once on `TransientTransactionError` |
| Confirm payment | payment update + booking update + ticket insert | Per booking |
| Cancel booking | booking update + bookingseats release | Per booking |
| Cancel trip | chunked 200 bookings per transaction + trip update | Admin operation, low frequency |
| Refund record | booking + refund + payment update | Per booking |

Rules: reads inside a transaction use the session; no external HTTP calls inside a transaction (gateway calls happen before/after); transactions have a 5 s `maxTimeMS`; write conflicts are surfaced as `409 STATE_CONFLICT` after one retry.

**Implemented now (ADR-028):** create and cancel run in `session.withTransaction` exactly as above. Expiry is a separate short transaction per booking, triggered by a read rather than a job: booking `PENDING_PAYMENT → EXPIRED` and its seat rows set `active:false` together. A duplicate-key error on `bookingseats` ends the transaction and is reported as `409 SEAT_UNAVAILABLE`; a duplicate `pnr` retries with a fresh reference (up to 3 attempts); a duplicate `idempotencyKey` returns the winner's booking.


## 7. Data lifecycle

| Data | Retention | Mechanism |
| --- | --- | --- |
| Pending bookings | 10 min | `expiresAt`; released lazily on the next read (ADR-028), sweeper when the payment phase lands |
| Idempotency keys | 24 h | TTL |
| Email outbox | 90 days after `SENT` | Scheduled cleanup |
| Audit logs | 2 years | TTL |
| Bookings, payments, refunds, tickets | 7 years | Archive job to cold storage after 2 years (Phase 2) |
| Sessions | 7 days idle | Better Auth / adapter |
| PII minimization | 2 years after travel: drop `passengers.idNumber`, mask phone | Scheduled anonymization job (Phase 2, documented in `SECURITY.md`) |

## 8. Schema versioning and migrations

- Mongoose schemas are code; `schemaVersion` is stored on `bookings` so readers can branch during rolling deploys.
- Index changes ship as explicit migration scripts (`db/migrations/<timestamp>_<name>.ts`) that use `createIndexes`/`collMod`; **no `autoIndex` in production**.
- Auth collection indexes follow `OD-3`: either the adapter creates them at startup or a migration does. The deploy runbook verifies session lookup and uniqueness before traffic.
- Expand → migrate → contract for breaking changes: add optional field, backfill in batches, switch reads, then remove.
- Every migration is forward-only, idempotent, logged, and tested against a restored snapshot.

## 9. Sizing (NFR-03 assumptions)

| Collection | Rows/year | Notes |
| --- | --- | --- |
| trips | ~15k | 50/day × 300 days |
| bookings | 400k | ~2.5 seats average |
| bookingseats | 1M | |
| payments | 450k | retries included |
| tickets | 400k | |
| auditlogs | 5M | TTL-bound |

Working set fits in RAM at M10/M20. Read replicas are unnecessary in v1; the search path is two indexed queries plus an aggregation over a bounded seat set (< 600 seats/train).
