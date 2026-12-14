# API Specification — Railway Express

**Status:** Draft for approval · **Version:** v1 · **Date:** 2026-12-08
**Base URL:** `https://api.example.com/api/v1` · **Format:** JSON (`application/json`), UTF-8
**Auth server:** `https://api.example.com/api/auth/*` (Better Auth, hosted in the Express API; not versioned under `/api/v1`)

This document is the wire contract. Request bodies are validated by Zod schemas owned by the server (`contracts/`); the OpenAPI 3.1 file is generated from those schemas in CI, and both are published as a versioned artefact consumed by the client. If this document and the schemas disagree, the schemas win and this document is fixed in the same PR.

---

## 1. Conventions

| Topic | Rule |
| --- | --- |
| Naming | `camelCase` JSON; IDs are 24-char hex strings |
| Money | Integer `amountPoisha`; `1 BDT = 100 poisha`; no decimals on the wire |
| Time | ISO-8601 UTC instants (`2026-12-08T10:15:00.000Z`); `serviceDate` is `YYYY-MM-DD` (Asia/Dhaka) |
| Success envelope | `{ "data": …, "meta": … }` (`meta` optional) |
| Error envelope | `{ "error": { "code", "message", "details"?, "requestId" } }` |
| Request ID | Server returns `X-Request-Id`; clients may send their own |
| Auth | HttpOnly session cookie (`better-auth.session_token`) set by `api.` on the parent domain; `credentials: include` |
| CSRF | State-changing requests must carry an `Origin` matching the allowlist (and `Sec-Fetch-Site` when present) |
| Versioning | URL path `/v1`; additive changes only; breaking changes require `/v2` with `Sunset` headers |
| Content type | `application/json` except payment callbacks (`application/x-www-form-urlencoded`) and ticket PDF |
| Max body | 100 KB JSON; 256 KB form |
| Caching | Public reads send `Cache-Control`; authenticated responses are `private, no-store` |

### 1.1 Pagination

Cursor-based:

```
GET /bookings?limit=20&cursor=eyJjIjoiMjAyNi0xMi0wOCJ9
→ 200 { "data": [...], "meta": { "nextCursor": "...", "hasMore": true } }
```

`limit` 1–50 (default 20). Cursors are opaque, signed, and expire after 24 h. Invalid cursor → `400 VALIDATION_ERROR`.

### 1.2 Idempotency

`Idempotency-Key` is **required** on `POST /bookings` and `POST /admin/bookings/:id/refunds`, optional elsewhere.

- Key scope: `(userId, route, key)`, retained 24 h.
- Same key + same body → cached response replay with header `Idempotent-Replayed: true`.
- Same key + different body → `422 IDEMPOTENCY_MISMATCH`.
- In-flight duplicate → `409 STATE_CONFLICT` with `Retry-After: 1`.

### 1.3 Standard errors

| HTTP | `code` | Notes |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | `details[] = {path, message}` |
| 400 | `INVALID_TICKET` | Ticket signature/payload invalid |
| 401 | `UNAUTHENTICATED` | Missing/expired session |
| 403 | `FORBIDDEN` | Role not allowed |
| 404 | `NOT_FOUND` | Includes resources the caller may not see |
| 402 | `PAYMENT_DECLINED` | Gateway rejects the attempt at initiation (risk/policy); no redirect issued |
| 409 | `SEAT_UNAVAILABLE` | `details.seatIds[]` |
| 409 | `STATE_CONFLICT` | Illegal transition, duplicate in-flight request |
| 410 | `BOOKING_EXPIRED` | Payment window closed; start over |
| 422 | `IDEMPOTENCY_MISMATCH` | New key required |
| 429 | `RATE_LIMITED` | `Retry-After`, `X-RateLimit-*` |
| 500 | `INTERNAL_ERROR` | Never leaks stack traces |
| 502 | `GATEWAY_UNAVAILABLE` | Safe to retry |

```json
{
  "error": {
    "code": "SEAT_UNAVAILABLE",
    "message": "One or more seats are no longer available.",
    "details": { "seatIds": ["665c1f...", "665c2a..."] },
    "requestId": "req_8f2c1a"
  }
}
```

### 1.4 Rate limits

| Scope | Limit | Key |
| --- | --- | --- |
| Public reads (`/stations`, `/trips*`) | 120 / min | IP |
| `POST /bookings` | 5 / min | user |
| Payment initiation | 5 / 10 min | booking |
| Ticket verification | 60 / min | IP |
| Admin mutations | 120 / min | user |
| Auth endpoints | Better Auth defaults (sign-in 3 / 10 s) | IP + identifier |
| IPN/callbacks | exempt from IP limits; signature + validation required | — |

Limits return `429` with `Retry-After` seconds. Rate-limit counters must be shared across API replicas; the v1 store is MongoDB (collection/index pending `G-01`). An in-memory store is dev-only, and a Redis-compatible store requires an ADR.

---

## 2. Public endpoints

### 2.1 `GET /stations`

Query: `query?` (2–60 chars, name/code/city), `limit` (1–50, default 20).

```json
{ "data": [{ "id": "665a...", "code": "DHK", "name": "Dhaka", "city": "Dhaka" }] }
```

Cache: `public, s-maxage=3600`.

### 2.2 `GET /trips`

Search dated trips.

| Query | Type | Rules |
| --- | --- | --- |
| `from` | ObjectId | required, active station |
| `to` | ObjectId | required, ≠ `from` |
| `date` | `YYYY-MM-DD` | required, today ≤ date ≤ today+30 |
| `classCode?` | string | filter classes returned |

```json
{
  "data": [
    {
      "tripId": "665d...",
      "train": { "code": "701", "name": "Subarna Express" },
      "route": { "id": "665b...", "name": "Dhaka–Chattogram" },
      "serviceDate": "2026-12-10",
      "departureAt": "2026-12-10T06:00:00.000Z",
      "arrivalAt": "2026-12-10T12:30:00.000Z",
      "durationMinutes": 390,
      "from": { "stationId": "665a...", "name": "Dhaka", "seq": 1 },
      "to": { "stationId": "665a2...", "name": "Chattogram", "seq": 4 },
      "classes": [
        { "classCode": "AC_CHAIR", "name": "AC Chair", "farePoisha": 125000, "seatsAvailable": 42 }
      ]
    }
  ],
  "meta": { "date": "2026-12-10", "count": 1 }
}
```

Cache: `public, s-maxage=30, stale-while-revalidate=60`. `seatsAvailable` is a snapshot; the seat map is authoritative.

### 2.3 `GET /trips/:tripId`

Returns trip detail with stop sequence and per-class availability. Guests allowed.

```json
{
  "data": {
    "tripId": "665d...",
    "status": "SCHEDULED",
    "train": { "code": "701", "name": "Subarna Express" },
    "serviceDate": "2026-12-10",
    "departureAt": "2026-12-10T06:00:00.000Z",
    "arrivalAt": "2026-12-10T12:30:00.000Z",
    "stops": [
      { "stationId": "665a...", "name": "Dhaka", "seq": 1, "arrivalAt": null, "departureAt": "2026-12-10T06:00:00.000Z" },
      { "stationId": "665a1...", "name": "Comilla", "seq": 2, "arrivalAt": "2026-12-10T08:05:00.000Z", "departureAt": "2026-12-10T08:10:00.000Z" }
    ],
    "classes": [{ "classCode": "AC_CHAIR", "farePoisha": 125000, "seatsAvailable": 42 }],
    "bookingCutoffAt": "2026-12-10T05:30:00.000Z"
  }
}
```

### 2.4 `GET /trips/:tripId/seat-map`

Query: `classCode` (required). Guest-readable.

```json
{
  "data": {
    "tripId": "665d...",
    "classCode": "AC_CHAIR",
    "coaches": [
      {
        "code": "A1",
        "rows": 10,
        "columns": 4,
        "seats": [
          { "seatId": "665c...", "label": "1A", "row": 1, "column": 1, "status": "AVAILABLE" },
          { "seatId": "665c1...", "label": "1B", "row": 1, "column": 2, "status": "RESERVED", "paymentExpiresAt": "2026-12-08T10:24:00.000Z" },
          { "seatId": "665c2...", "label": "1C", "row": 1, "column": 3, "status": "BOOKED" }
        ]
      }
    ],
    "updatedAt": "2026-12-08T10:13:00.000Z"
  }
}
```

`status ∈ {AVAILABLE, RESERVED, BOOKED}`. `RESERVED` means a `PENDING_PAYMENT` booking owns the seat until `paymentExpiresAt`; `BOOKED` means `CONFIRMED`. Cache: `no-cache`.

### 2.5 `GET /tickets/verify?token=`

Public, minimal disclosure. `token` is the signed ticket token (≤ 2048 chars).

```json
{
  "data": {
    "valid": true,
    "reason": null,
    "pnr": "7K4M2P9XQZ",
    "status": "CONFIRMED",
    "trip": { "trainCode": "701", "trainName": "Subarna Express", "serviceDate": "2026-12-10", "from": "Dhaka", "to": "Chattogram" },
    "passengers": [{ "name": "A. Rahman", "seatLabel": "A1-1A" }],
    "checkedAt": "2026-12-10T05:40:00.000Z"
  }
}
```

Invalid signature returns `400 INVALID_TICKET` (with `valid:false` only for well-formed but unusable tickets, e.g. `OUT_OF_WINDOW`). Never returns email, phone, ID number or payment data.

---

## 3. Passenger endpoints

All require a session. Ownership is enforced on every lookup; foreign resources return `404`.

### 3.1 `GET /me`

```json
{ "data": { "id": "user_...", "name": "A. Rahman", "email": "a@example.com", "role": "passenger", "emailVerified": true } }
```

### 3.2 `POST /bookings`

Headers: `Idempotency-Key` **required**.

Seat selection happens client-side; this call is the first server write and reserves the seats atomically. There is no hold to create or release.

```json
{
  "tripId": "665d...",
  "passengers": [
    { "seatId": "665c...", "name": "A. Rahman", "age": 34, "gender": "MALE", "idNumber": "1990123456789" },
    { "seatId": "665c1...", "name": "S. Rahman", "age": 31, "gender": "FEMALE" }
  ],
  "contact": { "email": "a@example.com", "phone": "+8801712345678" },
  "expectedTotalPoisha": 250000
}
```

| Field | Rules |
| --- | --- |
| `tripId` | exists, bookable, ≥ 30 min before departure |
| `passengers` | 1–6; distinct `seatId`s, all on `tripId` and one class |
| `name` | 2–80, letters/space/`.`/`-` |
| `age` | 1–120 |
| `gender` | `MALE\|FEMALE\|OTHER` |
| `idNumber?` | 4–30 alphanumeric |
| `contact.email` | valid, normalized lowercase |
| `contact.phone` | E.164 or `01XXXXXXXXX`, normalized |
| `expectedTotalPoisha?` | If present and ≠ server total → `409 STATE_CONFLICT` |

`201`:

```json
{
  "data": {
    "id": "665e...",
    "pnr": "7K4M2P9XQZ",
    "status": "PENDING_PAYMENT",
    "tripId": "665d...",
    "classCode": "AC_CHAIR",
    "seats": [{ "seatId": "665c...", "label": "A1-1A" }],
    "passengers": [{ "name": "A. Rahman", "age": 34, "gender": "MALE", "seatLabel": "A1-1A", "farePoisha": 125000 }],
    "totalAmountPoisha": 250000,
    "contact": { "email": "a@example.com", "phone": "+8801712345678" },
    "createdAt": "2026-12-08T10:14:00.000Z",
    "expiresAt": "2026-12-08T10:24:00.000Z",
    "confirmedAt": null,
    "cancelledAt": null,
    "refundEligible": false
  }
}
```

Errors: `409 SEAT_UNAVAILABLE` with `details.seatIds[]` (nothing was created or charged); `409 STATE_CONFLICT` with `details.reason ∈ {TRIP_NOT_BOOKABLE, UNPAID_BOOKING_LIMIT, ACTIVE_SEAT_LIMIT}`; `422 IDEMPOTENCY_MISMATCH`; `429 RATE_LIMITED`.

### 3.3 `GET /bookings`

Query: `status?` (comma list), `cursor`, `limit`. Returns the caller's bookings, newest first.

### 3.4 `GET /bookings/:id`

Full booking (owner, staff, admin). `404` for non-owners. Includes `payment` summary when one exists:

```json
{ "payment": { "status": "SUCCESS", "paidAt": "2026-12-08T10:16:00.000Z", "amountPoisha": 250000 } }
```

### 3.5 `POST /bookings/:id/payments`

No body. Reuses an active `INITIATED` payment or creates the next attempt.

`201`:

```json
{
  "data": {
    "paymentId": "665g...",
    "bookingId": "665e...",
    "gatewayUrl": "https://sandbox.sslcommerz.com/EasyCheckOut/testc...",
    "amountPoisha": 250000,
    "expiresAt": "2026-12-08T10:24:00.000Z"
  }
}
```

Errors: `409 STATE_CONFLICT` (not `PENDING_PAYMENT`, already paid), `410 BOOKING_EXPIRED`, `502 GATEWAY_UNAVAILABLE`.

The browser must navigate to `gatewayUrl`; it must not construct gateway requests itself.

### 3.6 `POST /bookings/:id/cancel`

```json
{ "reason": "Change of plans" }
```

`200` returns the booking with `status: "CANCELLED"`, `refundEligible`, `refundReason`. `409 STATE_CONFLICT` if already cancelled/refunded/expired or if the trip has departed.

### 3.7 `GET /bookings/:id/ticket`

Returns `application/pdf`. Owner, staff, admin. `409 STATE_CONFLICT` unless `CONFIRMED`. Headers: `Cache-Control: private, no-store`, `Content-Disposition: attachment; filename="ticket-{pnr}.pdf"`.

---

## 4. Staff and admin endpoints

Role `counter_staff` may call only the read/verify endpoints. Admin may call all. Every mutation is audited.

### 4.1 `GET /admin/bookings`

Query: `q?` (PNR, email, phone), `tripId?`, `status?`, `from?`, `to?`, `cursor`, `limit` (1–100). Search is indexed; `q` shorter than 3 chars → `400`.

```json
{
  "data": [{ "id": "665e...", "pnr": "7K4M2P9XQZ", "status": "CONFIRMED", "passengerCount": 2, "totalAmountPoisha": 250000, "contact": { "email": "a@example.com" }, "trip": { "tripId": "665d...", "serviceDate": "2026-12-10" } }],
  "meta": { "nextCursor": null, "hasMore": false, "count": 1 }
}
```

### 4.2 `GET /admin/bookings/:id`

Same as passenger detail, plus `payment`, `refunds[]`, `auditSummary`.

### 4.3 `POST /admin/bookings/:id/cancel`

Body `{ reason }`; same rules as passenger cancellation but ignores the 24 h cut-off (operator discretion). Sets `refundEligible` per current policy and `cancelledBy`.

### 4.4 `POST /admin/bookings/:id/refunds`

Headers: `Idempotency-Key` **required**.

```json
{ "amountPoisha": 250000, "method": "MANUAL", "note": "Bank transfer ref 88213" }
```

Rules: booking `CANCELLED` or `PAYMENT_EXCEPTION`; `refundEligible=true`; `amountPoisha ≤ payment.amountPoisha`; `method ∈ {MANUAL}` in v1 (`GATEWAY` is reserved and feature-flagged off until Phase 2).

`201`:

```json
{ "data": { "id": "665h...", "bookingId": "665e...", "amountPoisha": 250000, "status": "COMPLETED", "method": "MANUAL", "refundTransId": "RF-665e-1", "completedAt": "2026-12-08T12:00:00.000Z" } }
```

### 4.5 `GET /admin/payments/exceptions`

Lists bookings in `PAYMENT_EXCEPTION` (with their `EXCEPTION` payments) that need refund or review, with age and amount.

### 4.6 `POST /admin/payments/:id/reconcile`

Forces a gateway query + validation for one payment. Returns the resolved payment or `202` when the gateway is still processing.

### 4.7 `POST /admin/trips/generate`

```json
{ "scheduleId": "665i...", "from": "2026-12-09", "to": "2026-12-31" }
```

Idempotent. Max range 60 days. Returns `{ created, skipped, trips[] }`.

### 4.8 `POST /admin/trips/:id/cancel`

```json
{ "reason": "Flooding on the line" }
```

`202` accepted; cancellation of affected bookings is chunked. Returns `{ tripId, status: "CANCELLED", affectedBookings: 182 }` and the progress is visible in audit logs/`GET /admin/trips/:id`.

### 4.9 Catalogue resources

Common rules: `GET` list (cursor, `active?`), `GET :id`, `POST` create, `PATCH :id` update, `DELETE :id` soft-disable (409 when referenced by future trips/bookings). All mutations audited.

User and role administration is **not** re-implemented here: it uses the Better Auth admin plugin endpoints (`/api/auth/admin/*`) on the API host, called from the web origin with credentials, with the same role checks and audit hooks.

| Resource | Path | Key fields |
| --- | --- | --- |
| Stations | `/admin/stations` | `code`, `name`, `nameBn`, `city`, `active` |
| Routes | `/admin/routes` | `code`, `name`, `stops[{stationId, seq, distanceKm, arrivalOffsetMin, departureOffsetMin}]` |
| Coach classes | `/admin/coach-classes` | `code`, `name`, `displayOrder` |
| Trains | `/admin/trains` | `code`, `name`, `fromStation`, `toStation`, `durationMinutes`, `active`, `createdBy` (server-set) |
| Coaches | `/admin/trains/:trainId/coaches` | `code`, `classCode`, `layout{rows,columns}`, generates seats |
| Schedules | `/admin/schedules` | `routeId`, `trainId`, `departureTime`, `operatingDays[]`, `validFrom/validTo` |
| Trips | `/admin/trips` | read-only list + generate/cancel; no manual create in v1 |
| Fares | `/admin/fares` | `routeId`, `fromSeq`, `toSeq`, `classCode`, `amountPoisha`, `active` |

**Trains ownership.** `counter_staff` may create trains and then read, update or soft-disable only trains whose `createdBy` is their own user id; `admin` manages all trains. A train outside the caller's scope answers `404`, not `403`, so ownership is not disclosed. The response embeds a creator snapshot:

```json
{
  "id": "665a...",
  "code": "701",
  "name": "Suborno Express",
  "fromStation": "Dhaka",
  "toStation": "Chattogram",
  "durationMinutes": 390,
  "active": true,
  "createdBy": {
    "id": "6b1d...",
    "name": "Ayesha Rahman",
    "email": "ayesha@example.com",
    "role": "counter_staff"
  },
  "createdAt": "2026-12-14T18:52:26.420Z",
  "updatedAt": "2026-12-14T18:52:28.460Z"
}
```

`fromStation` and `toStation` are 2–60 characters and must differ (case-insensitive). `durationMinutes` is a whole number from 1 to 2880 (48 hours). Create requires all three; `PATCH` may send any subset. These are a service summary until stations/routes/schedules ship (ADR-026), so legacy rows may return `null` until an operator or admin fills them in.

`createdBy` is `null` only for legacy rows created before ownership was tracked; admins can still edit those. `DELETE /admin/trains/:id` is a soft-disable (`active: false`) and is idempotent. Every train mutation writes `train.create`, `train.update` or `train.delete` to the audit log. List search (`q`) matches code, name and both station names.

Example — create a station:

```http
POST /admin/stations
{ "code": "DHK", "name": "Dhaka", "nameBn": "ঢাকা", "city": "Dhaka" }
→ 201 { "data": { "id": "665a...", "code": "DHK", "name": "Dhaka", "active": true } }
```

Example — replace route stops (`PUT /admin/routes/:id/stops`): body `{ "stops": [...] }`, validated for contiguity and increasing distance; rejected with `409 STATE_CONFLICT` if future trips exist on the route.

### 4.10 `GET /admin/audit-logs`

Query: `entityType?`, `entityId?`, `actorId?`, `action?`, `from?`, `to?`, `cursor`. Append-only; no write endpoint.

---

## 5. Payment gateway endpoints (unauthenticated, signature-verified)

These endpoints live on the API host because SSLCommerz requires public URLs. They are **not** under `/api/v1` versioning (gateway contract is fixed) but share middleware.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/payments/ipn` | Server-to-server IPN |
| `POST` | `/payments/callback/success` | Browser return after success |
| `POST` | `/payments/callback/fail` | Browser return after failure |
| `POST` | `/payments/callback/cancel` | Browser return after cancellation |

Behaviour:

1. Parse form body (`application/x-www-form-urlencoded`, ≤ 256 KB).
2. Look up `tran_id`; unknown → `200 OK` (no information leak).
3. Verify `verify_sign` if present (MD5 algorithm, constant-time compare); fail → `400`.
4. Validate `val_id` with SSLCommerz; only `VALID`/`VALIDATED` + exact amount/currency/tranId confirm the booking.
5. Respond:
   - IPN: `200 text/plain "OK"`.
   - Browser callbacks: `303 See Other` to `https://app.example.com/account/bookings/{id}?payment={success|failed|cancelled}`. The redirect carries no authoritative state; the app re-reads the booking.

Duplicate deliveries are expected and produce no state change. `value_a`/`value_b` are treated as hints only.

---

## 6. Health and operations

| Path | Purpose | Notes |
| --- | --- | --- |
| `GET /health/live` | Process alive | No DB access |
| `GET /health/ready` | DB ping + job freshness | `503` when DB or critical job is stale |
| `GET /metrics` | Prometheus (internal network only) | Bearer token |
| `GET /version` | Build SHA + schemaVersion | Public, no secrets |

---

## 7. Contract governance

- The server-owned `contracts/` schema set is the single source of truth for request/response shapes. The published artefact (private package and/or `openapi.json`) is what the client consumes and pins (`OD-1`).
- CI runs: schema unit tests, OpenAPI generation diff, and a consumer test that the client can parse every documented example.
- A contract change is not complete until the artefact is republished and the client pins the new version; breaking changes require a coordinated server-first rollout.
- Response changes are additive only within `v1`. Removing/renaming a field requires `v2`.
- Deprecations announce `Deprecation` + `Sunset` headers for at least 90 days.
- Errors never include stack traces, SQL/Mongo internals, gateway credentials, or PII beyond the authenticated caller's own data.

## 8. Endpoint summary

| Method | Path | Auth | Idempotent |
| --- | --- | --- | --- |
| GET | `/stations` | — | — |
| GET | `/trips` | — | — |
| GET | `/trips/:tripId` | — | — |
| GET | `/trips/:tripId/seat-map` | — | — |
| GET | `/tickets/verify` | — | — |
| POST | `/bookings` | passenger | **key required** |
| GET | `/bookings`, `/bookings/:id` | passenger | — |
| POST | `/bookings/:id/payments` | passenger | reuse active attempt |
| POST | `/bookings/:id/cancel` | passenger | conditional |
| GET | `/bookings/:id/ticket` | owner/staff/admin | — |
| GET | `/admin/*` | staff/admin | — |
| POST | `/admin/bookings/:id/refunds` | admin | **key required** |
| POST | `/admin/trips/generate`, `/admin/trips/:id/cancel` | admin | generation yes, cancel conditional |
| POST | `/payments/ipn`, `/payments/callback/*` | gateway | yes |
| GET | `/health/*`, `/version` | — | — |
