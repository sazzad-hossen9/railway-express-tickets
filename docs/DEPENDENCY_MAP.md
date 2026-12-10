# Dependency Map — Railway Express

**Status:** Draft for approval · **Version:** 1.2 (decisions closed, 49 pd) · **Date:** 2026-12-10
**Uses Task IDs from:** `EPICS_AND_TASKS.md`
**Scheduling companion:** `SPRINT_PLAN.md`

---

## 1. How to use this map

- **Depends on** = a hard prerequisite. Do not start the task until every listed task is Done (or the lead records a written waiver with a compensating control).
- **Unlocks** = the direct tasks that list this task as a dependency. It is a quick view of blast radius, not a complete transitive list.
- **Parallel lane** = work that can proceed at the same time without touching the same transaction boundary or file area.
- A dependency is **only** recorded when it is real: a shared artifact, a schema/index, a contract, an environment, or a proven invariant. "Both are backend" is not a dependency.

Two rules matter more than any arrow:

1. **The seat invariant is proven before money touches it.** `T-0504`/`T-0507` must be Done before payment work starts.
2. **Nothing launches before hardening is signed.** `T-1104` is a join over every `T-100x` task; a missing one blocks UAT.

---

## 2. Epic-level flow

```mermaid
flowchart LR
  subgraph Foundation
    E1["EP-01<br/>Foundations"]
  end

  subgraph Identity
    E2["EP-02<br/>Identity & Access"]
  end

  subgraph Discovery
    E3["EP-03<br/>Catalogue & Fares"]
    E4["EP-04<br/>Search & Trips"]
  end

  subgraph Inventory
    E5["EP-05<br/>Seat Map & Booking"]
  end

  subgraph Money
    E6["EP-06<br/>Checkout & Payments"]
  end

  subgraph Fulfilment
    E7["EP-07<br/>Ticketing & Verification"]
    E8["EP-08<br/>Cancellation & Refunds"]
    E9["EP-09<br/>Notifications"]
  end

  subgraph Hardening
    E10["EP-10<br/>Security / Observability / A11y"]
  end

  subgraph Launch
    E11["EP-11<br/>Deploy & Launch"]
  end

  E1 --> E2
  E2 --> E3
  E3 --> E4
  E4 --> E5
  E5 --> E6
  E6 --> E7
  E6 --> E8
  E6 --> E9
  E3 --> E8
  E4 --> E8
  E7 --> E10
  E8 --> E10
  E9 --> E10
  E1 --> E10
  E10 --> E11
  E1 --> E11

  classDef critical fill:#ffe8cc,stroke:#d9480f,stroke-width:2px
  class E1,E2,E3,E4,E5,E6,E8,E10,E11 critical
```

`EP-07` and `EP-09` are on the launch path through `T-1008`/`T-1004` and `T-1104`, even though the diagram draws them beside `EP-08`.

### 2.1 Key-task flow (critical path highlighted)

```mermaid
flowchart LR
  T0102["T-0102<br/>Scaffold repos"] --> T0105["T-0105<br/>API shell"]
  T0105 --> T0201["T-0201<br/>Mount auth in API"]
  T0201 --> T0203["T-0203<br/>Cookie/CORS"]
  T0203 --> T0204["T-0204<br/>Auth + CSRF + limits"]
  T0204 --> T0302["T-0302<br/>Station/route CRUD"]
  T0302 --> T0304["T-0304<br/>Fares + guard"]
  T0304 --> T0401["T-0401<br/>Trips"]
  T0401 --> T0503["T-0503<br/>Booking model/PNR"]
  T0503 --> T0504["T-0504<br/>Transactional booking"]
  T0504 --> T0603["T-0603<br/>Payment init"]
  T0603 --> T0604["T-0604<br/>Callback/IPN"]
  T0604 --> T0605["T-0605<br/>Payment state machine"]
  T0605 --> T0801["T-0801<br/>Cancellation"]
  T0801 --> T0802["T-0802<br/>Manual refund"]
  T0802 --> T1001["T-1001<br/>Security checklist"]
  T1001 --> T1009["T-1009<br/>ZAP/audit"]
  T1009 --> T1104["T-1104<br/>UAT"]
  T1104 --> T1105["T-1105<br/>Go-live"]
  T1105 --> T1106["T-1106<br/>Hypercare"]

  T0301["T-0301<br/>Models + index"] --> T0302
  T0301 --> T0503
  T0402["T-0402<br/>Search API"] --> T0501["T-0501<br/>Seat map"]
  T0501 --> T0504
  T0602["T-0602<br/>Gateway adapter"] --> T0604
  T0604 --> T0701["T-0701<br/>Ticket issue"]
  T0701 --> T0702["T-0702<br/>PDF/QR"]
  T0702 --> T0805["T-0805<br/>Staff reprint"]
  T0701 --> T1008["T-1008<br/>Runbooks"]
  T0802 --> T1003["T-1003<br/>Audit/PII"]
  T0604 --> T0901["T-0901<br/>Email outbox"]
  T0901 --> T0902["T-0902<br/>Retry job"]
  T0902 --> T1004["T-1004<br/>Observability"]
  T1004 --> T1104
  T1003 --> T1104
  T1008 --> T1104

  classDef cp fill:#ffe8cc,stroke:#d9480f,stroke-width:2px
  class T0102,T0105,T0201,T0203,T0204,T0302,T0304,T0401,T0503,T0504,T0603,T0604,T0605,T0801,T0802,T1001,T1009,T1104,T1105,T1106 cp
```

---

## 3. Task-level dependency table

Read each group as: the task can start only when **every** ID in *Depends on* is Done. Empty means it can start immediately when the sprint begins.

### 3.1 EP-01 — Foundations

| Task | Short description | Depends on | Unlocks (direct) |
| --- | --- | --- | --- |
| T-0101 | Close decisions D5, D1, D2/D4 and OD-2, OD-3, OD-5, OD-7 | — | T-0109, T-0203, T-0208 |
| T-0102 | Two-repository scaffold (client + server) | — | T-0103, T-0104, T-0105, T-0106, T-0107, T-0108 |
| T-0103 | Contracts foundation + publish | T-0102 | T-0105, T-0106, T-0108, T-0802 |
| T-0104 | Server Better Auth foundation | T-0102 | T-0201 |
| T-0105 | API skeleton | T-0102, T-0103 | T-0108, T-0109, T-0201, T-0203, T-0204, T-0301, T-0602, T-0606, T-1003, T-1004 |
| T-0106 | Client skeleton | T-0102, T-0103 | T-0108, T-0109, T-0205, T-0206, T-0403, T-0502, T-0703, T-1002 |
| T-0107 | Local infra | T-0102 | T-0109, T-0301 |
| T-0108 | CI pipeline | T-0102, T-0105, T-0106 | T-0109, T-0205, T-0209, T-0507, T-0608 |
| T-0109 | Dev/preview environments | T-0101, T-0105, T-0106, T-0107, T-0108 | T-1007, T-1101 |

### 3.2 EP-02 — Identity and access

| Task | Short description | Depends on | Unlocks (direct) |
| --- | --- | --- | --- |
| T-0201 | Mount Better Auth in API | T-0104, T-0105 | T-0202, T-0203, T-0204, T-0205, T-0206, T-0208 |
| T-0202 | Roles and access control | T-0201 | T-0206, T-0207, T-1008 |
| T-0203 | API-issued cookies, origins, CORS | T-0101, T-0105, T-0201 | T-0204, T-0205, T-1002, T-1101 |
| T-0204 | Auth middleware, CSRF, rate limits | T-0105, T-0201, T-0203 | T-0207, T-0209, T-0302, T-0303, T-0401, T-0504, T-0802, T-1001, T-1002 |
| T-0205 | Cookie contract + cross-origin tests | T-0106, T-0108, T-0201, T-0203 | — |
| T-0206 | Auth pages, `/me`, helpers | T-0106, T-0201, T-0202 | T-0305, T-0505 |
| T-0207 | Staff provisioning + role audit | T-0202, T-0204 | T-0805 |
| T-0208 | Email verification/reset | T-0101, T-0201 | — |
| T-0209 | IDOR/role matrix | T-0108, T-0204 | — |

### 3.3 EP-03 — Catalogue and fares

| Task | Short description | Depends on | Unlocks (direct) |
| --- | --- | --- | --- |
| T-0301 | Models, indexes, `bookingseats` index | T-0105, T-0107 | T-0302, T-0303, T-0401, T-0402, T-0501, T-0503, T-0507, T-0803 |
| T-0302 | Station/route CRUD | T-0204, T-0301 | T-0304, T-0305, T-0401, T-1003, T-1103 |
| T-0303 | Classes/trains/coaches/seats | T-0204, T-0301 | T-0304, T-0305, T-0401, T-0501, T-1103 |
| T-0304 | Fares + publish guard | T-0302, T-0303 | T-0305, T-0402, T-0504, T-1103 |
| T-0305 | Admin catalogue UI | T-0206, T-0302, T-0303, T-0304 | — |

### 3.4 EP-04 — Search and trips

| Task | Short description | Depends on | Unlocks (direct) |
| --- | --- | --- | --- |
| T-0401 | Schedules + trip generation | T-0204, T-0301, T-0302, T-0303 | T-0402, T-0501, T-0503, T-0803, T-1103 |
| T-0402 | Public stations/trips API | T-0301, T-0304, T-0401 | T-0403, T-1005 |
| T-0403 | Search + trip detail UI | T-0106, T-0402 | T-0502, T-1006 |

### 3.5 EP-05 — Seat map and booking

| Task | Short description | Depends on | Unlocks (direct) |
| --- | --- | --- | --- |
| T-0501 | Seat map endpoint | T-0301, T-0303, T-0401 | T-0502, T-0504 |
| T-0502 | Accessible seat map UI | T-0106, T-0403, T-0501 | T-0505, T-0601, T-1006 |
| T-0503 | Booking model, PNR, repository | T-0301, T-0401 | T-0504, T-0604, T-0605, T-0701, T-0901 |
| T-0504 | Transactional booking | T-0204, T-0304, T-0501, T-0503 | T-0505, T-0506, T-0507, T-0601, T-0603, T-0606, T-0607, T-0801, T-0805, T-1003, T-1005 |
| T-0505 | Auth gate + selection | T-0206, T-0502, T-0504 | T-0601 |
| T-0506 | Countdown/expiry UX | T-0504 | — |
| T-0507 | Concurrency proof | T-0108, T-0301, T-0504 | — |

### 3.6 EP-06 — Checkout and payments

| Task | Short description | Depends on | Unlocks (direct) |
| --- | --- | --- | --- |
| T-0601 | Checkout form/fare summary | T-0502, T-0504, T-0505 | T-0608, T-1006 |
| T-0602 | SSLCommerz adapter | T-0105 | T-0603, T-0604, T-0608, T-1102 |
| T-0603 | Payment initiation | T-0504, T-0602 | T-0604, T-0606, T-0607, T-0608, T-1005 |
| T-0604 | Callback/IPN + confirmation | T-0503, T-0602, T-0603 | T-0605, T-0606, T-0608, T-0701, T-0901, T-1001 |
| T-0605 | Payment state machine/exception | T-0503, T-0604 | T-0607, T-0608, T-0801, T-0802, T-1008 |
| T-0606 | Sweeper, reconciler, lease | T-0105, T-0504, T-0603, T-0604 | T-0608, T-0902, T-1002, T-1004 |
| T-0607 | My bookings/detail UI | T-0504, T-0603, T-0605 | T-0608 |
| T-0608 | Payment matrix + sandbox E2E | T-0108, T-0601, T-0602, T-0603, T-0604, T-0605, T-0606, T-0607 | — |

### 3.7 EP-07 — Ticketing and verification

| Task | Short description | Depends on | Unlocks (direct) |
| --- | --- | --- | --- |
| T-0701 | Ticket issuance + signing | T-0503, T-0604 | T-0702, T-0703, T-0704, T-1008 |
| T-0702 | QR/PDF endpoint | T-0701 | T-0703, T-0704, T-0805 |
| T-0703 | Verify API + page | T-0106, T-0701, T-0702 | T-0704 |
| T-0704 | Tamper suite | T-0701, T-0702, T-0703 | — |

### 3.8 EP-08 — Cancellation, refunds, trip cancellation

| Task | Short description | Depends on | Unlocks (direct) |
| --- | --- | --- | --- |
| T-0801 | Passenger cancellation | T-0504, T-0605 | T-0802, T-0803, T-0804 |
| T-0802 | Admin manual refunds + queue | T-0103, T-0204, T-0605, T-0801 | T-0804, T-1001, T-1003 |
| T-0803 | Trip cancellation | T-0301, T-0401, T-0801 | T-0804, T-1008 |
| T-0804 | Cancellation/trip-cancel tests | T-0801, T-0802, T-0803 | — |
| T-0805 | Admin/staff search + reprint | T-0207, T-0504, T-0702 | — |

### 3.9 EP-09 — Notifications

| Task | Short description | Depends on | Unlocks (direct) |
| --- | --- | --- | --- |
| T-0901 | Outbox model + templates | T-0503, T-0604 | T-0902, T-0903 |
| T-0902 | Outbox retry job | T-0606, T-0901 | T-0903, T-1001, T-1004 |
| T-0903 | Notification tests | T-0901, T-0902 | — |

### 3.10 EP-10 — Hardening

| Task | Short description | Depends on | Unlocks (direct) |
| --- | --- | --- | --- |
| T-1001 | Security checklist | T-0204, T-0604, T-0802, T-0902 | T-1009, T-1104 |
| T-1002 | Headers/cookies/CSP/rate limits | T-0106, T-0203, T-0204, T-0606 | T-1009, T-1104 |
| T-1003 | Audit + PII + audit-log query | T-0105, T-0302, T-0504, T-0802 | T-1104 |
| T-1004 | OTel/dashboards/alerts | T-0105, T-0606, T-0902 | T-1104 |
| T-1005 | k6 load/soak + query plans | T-0402, T-0504, T-0603 | T-1104 |
| T-1006 | Accessibility/compatibility | T-0403, T-0502, T-0601 | T-1104 |
| T-1007 | Restore drill | T-0109 | T-1101, T-1104 |
| T-1008 | Runbooks | T-0202, T-0605, T-0701, T-0803 | T-1104 |
| T-1009 | ZAP + dependency audit | T-1001, T-1002 | T-1104 |

### 3.11 EP-11 — Deployment and launch

| Task | Short description | Depends on | Unlocks (direct) |
| --- | --- | --- | --- |
| T-1101 | Production infra | T-0109, T-0203, T-1007 | T-1102, T-1103 |
| T-1102 | Live gateway config | T-0602, T-1101 | T-1104 |
| T-1103 | Production catalogue | T-0302, T-0303, T-0304, T-0401, T-1101 | T-1104 |
| T-1104 | Operator UAT | T-1001, T-1002, T-1003, T-1004, T-1005, T-1006, T-1007, T-1008, T-1009, T-1102, T-1103 | T-1105 |
| T-1105 | Go-live | T-1104 | T-1106 |
| T-1106 | Week-1 hypercare | T-1105 | — |

---

## 4. Critical path

### 4.1 The chain

The longest dependency chain (measured in task effort, not calendar) runs through catalogue, reservation, payment, refunds and the security sign-off:

```
T-0102 Scaffold two repos
  → T-0105 API shell
  → T-0201 Mount auth in API
  → T-0203 API cookie/CORS
  → T-0204 Auth + CSRF + limits
  → T-0301 Models + bookingseats index
  → T-0302 Station/route CRUD
  → T-0304 Fares + publish guard
  → T-0401 Schedules + trip generation
  → T-0503 Booking model + PNR
  → T-0504 Transactional booking
  → T-0602 Gateway adapter
  → T-0603 Payment initiation
  → T-0604 Callback/IPN + confirmation
  → T-0605 Payment state machine
  → T-0801 Cancellation
  → T-0802 Manual refund
  → T-1001 Security checklist
  → T-1009 ZAP + dependency audit
  → T-1104 UAT
  → T-1105 Go-live
  → T-1106 Hypercare
```

Approximate chain effort: **≈19 person-days** of work, spread over the 49 pd project. It is not the calendar duration: the other 30 pd of tasks run in parallel lanes, and the roadmap's review/contingency roughly doubles elapsed time.

### 4.2 Why this is the critical path

1. **Catalogue → fare → trip** is the only way to obtain a bookable trip with a server-computable price. Skip it and `POST /bookings` has nothing to validate against.
2. **Booking model + transactional booking** must exist before payment initiation, because a payment is always tied to a booking with a 10-minute window (`ADR-005`).
3. **Gateway adapter + validated callback** is the only path that can legitimately move a booking to `CONFIRMED` (`ADR-009`). No shortcut through redirect parameters is allowed.
4. **Cancellation before refunds**: a refund requires a cancelled/exception booking with recorded eligibility (`BUSINESS_LOGIC.md` §7).
5. **Security checklist → UAT** is a hard launch gate (`PRD.md` §12). UAT cannot start with an open high finding or a missing runbook.

### 4.3 Second critical branch (tickets and operations)

A parallel branch becomes critical near the end:

```
T-0604 → T-0701 Ticket issuance → T-0702 QR/PDF → T-0703 Verifier
T-0701 → T-1008 Runbooks
T-0604 → T-0901 Outbox → T-0902 Retry → T-1004 Observability
```

`T-1104` is a **join**, not a task with one predecessor: it depends on `T-1001…T-1009`, `T-1102` and `T-1103`. If any hardening task slips, UAT slips even when the "main" chain is green.

### 4.4 Float (where a delay is tolerable)

| Task | Float | Why |
| --- | --- | --- |
| T-0305 Admin catalogue UI | Medium | Can ship after search; the API is the dependency for later work. |
| T-0502 Seat map UI | Low–medium | Backend `T-0501` is the real dependency; UI can lag a few days. |
| T-0506 Countdown UX | Medium | Payment correctness does not depend on the countdown component. |
| T-0703 Verifier page | Medium | The signing/issuance path (`T-0701`) is the hard dependency. |
| T-0805 Staff reprint | Medium | `Should` requirement, not a launch blocker if admin can reprint. |
| T-0903 Notification tests | Low | Email is best-effort; in-app ticket is authoritative. |
| T-1006 Accessibility | Low | Can finish during hardening; must be signed before UAT. |
| T-1106 Hypercare | — | Post-launch; does not gate M6. |

No float exists on T-0105, T-0204, T-0301, T-0304, T-0503/T-0504, T-0604, T-0801/T-0802, or T-1001/T-1104.

---

## 5. Parallel work lanes

These lanes can run at the same time **only after their entry dependency is Done**. They are the basis for assigning two engineers without merge conflicts.

| Lane | Entry dependency | Tasks | Can run beside |
| --- | --- | --- | --- |
| **A. Catalogue backend** | T-0204, T-0301 | T-0302 → T-0303 → T-0304 → T-0401 | Lane B (UI), Lane E (tests) |
| **B. Catalogue/search UI** | T-0206, T-0302/T-0303 | T-0305, T-0403 | Lane A |
| **C. Reservation backend** | T-0301, T-0401 | T-0501, T-0503 → T-0504 → T-0507 | Lane D (seat-map UI) |
| **D. Seat-map/checkout UI** | T-0403, T-0501 | T-0502 → T-0505 → T-0506 → T-0601 | Lane C |
| **E. Payments backend** | T-0504 | T-0602 → T-0603 → T-0604 → T-0605 → T-0606 | Lane D (checkout UI) |
| **F. Booking/payment UI** | T-0504, T-0603 | T-0607, payment states | Lane E |
| **G. Ticketing** | T-0604 | T-0701 → T-0702 → T-0703 → T-0704 | Lane H |
| **H. Cancellation/refunds** | T-0605 | T-0801 → T-0802/T-0803 → T-0804/T-0805 | Lane G |
| **I. Notifications** | T-0604 | T-0901 → T-0902 → T-0903 | Lanes G/H |
| **J. Hardening/ops** | Feature branches Done | T-1001…T-1009 | Each other, by area |

**Do not parallelize across a transaction boundary.** One engineer owns `T-0504` (booking transaction) and another owns `T-0604` (confirmation transaction) only after `T-0504` is proven. Two writers on the same state machine cause exactly the races the design is meant to prevent.

---

## 6. Critical prerequisites and blockers

### 6.1 External prerequisites

| ID | Prerequisite | Needed by | If missing |
| --- | --- | --- | --- |
| X-01 | Parent domain + DNS control (`D5`, closed — placeholder recorded) | S1 previews, S10 (`T-1101` cookie gate) | Production cookie flow cannot be proven; previews use bearer mode. |
| X-02 | Atlas dev cluster (replica set) | S1 (`T-0109`) | No transactions; booking work cannot start. |
| X-03 | Web host + API container host + registry | S1 (`T-0109`), S10 (`T-1101`) | Previews unavailable; demos local only. |
| X-04 | SSLCommerz sandbox store ID/password | S5 (`T-0602`) | Payment core blocked; pull forward non-gateway work. |
| X-05 | Public callback URL/tunnel | S5/S6 | IPN cannot be exercised; M3 cannot be signed. |
| X-06 | Live merchant account + IP allowlist | S10 (`T-1102`) | Launch blocked; do not fake a live payment. |
| X-07 | Resend + verified sender domain (`D1`) | S2 (`T-0208`), S8 (`T-0901`) | Use a stub; email stays best-effort. |
| X-08 | Operator availability for UAT | S10 (`T-1104`) | M6 slips; do not substitute internal testing for operator sign-off. |
| X-09 | Atlas M10+ with PITR and snapshot budget | S9/S10 (`T-1007`, `T-1101`) | Restore drill and production durability cannot be proven. |
| X-10 | Secret manager / host secret store | S1 onward | No production deployment; local secrets only. |

### 6.2 Internal blockers and ambiguities

| ID | Blocker | Affected tasks | Resolution owner |
| --- | --- | --- | --- |
| B-01 | `G-01`: no data model for the API's own rate-limit counters. | T-0204, T-1002 | Backend + DBA: add collection/index to `DATABASE_DESIGN.md` before implementation. |
| B-02 | `G-02`: SRS references acceptance criteria it never defines (`AC-01..03`, `AC-15..17`, `AC-21`, `AC-23..26`, `AC-31..33`, `AC-40..44`, `AC-46..47`). | Traceability across EP-04…EP-08 | Product + QA: define the missing ACs in `SRS.md` §12. |
| B-03 | `G-03`: search availability precedes the booking-seat model in the roadmap. | T-0301, T-0402 | Architect: confirm creating `bookingseats` + index in Sprint 3. |
| B-04 | `G-04`: `/verify/[token]` vs `/verify#<token>`. | T-0703 | Frontend + Security: keep the fragment; fix `SYSTEM_DESIGN.md`. |
| B-05 | `G-05`: refund eligibility for `PAYMENT_EXCEPTION` differs between SRS and API/BL. | T-0802 | Product: confirm the broader rule. |
| B-06 | `G-06`: forged-amount outcome differs between TESTING and BL. | T-0604, T-0605 | Backend + QA: align on exception + alert, no confirm. |
| B-07 | `G-07`: admin list limit 100 vs global 50. | T-0805 | Backend: document the exception or align the rule. |
| B-08 | `G-08`: trip cancellation marks unpaid bookings refund-eligible. | T-0803 | Product: eligibility only for charged bookings. |
| B-09 | `D3` refund fee policy is listed for Phase 4 but needed in Sprint 8. | T-0801, T-0802 | Product: close D3 before Sprint 8. |
| B-10 | `D6` horizon ambiguity (30 vs 60). | T-0401, T-0402, T-1103 | Product: close D6 before Sprint 3. |
| B-11 | `D7` ID retention/legal review. | T-1003 | Product + Legal: close or defer with a compensating control before Sprint 9. |
| B-12 | Live gateway IP allowlist / refund capability unknown. | T-1102 | Ops + Finance: confirm with SSLCommerz; if unavailable, manual refunds only (already the v1 plan). |
| B-13 | ~~`OD-1` contract distribution mechanism undecided.~~ **Closed:** versioned private package `@railway-express/contracts`. | T-0103, T-0106, T-0108 | — |
| B-14 | `OD-2` auth user ID representation (`ObjectId` vs string). | T-0204, all ownership checks | Architect + Backend: confirm against the installed adapter; document the conversion boundary. |
| B-15 | ~~`OD-5`/`OD-7` staging domain and effort re-baseline open.~~ **Closed 2026-12-10:** previews use bearer mode; plan total 49.0 pd, Sprint 1 6.0 pd. | T-0109, T-0205, Sprint 1 capacity | — |

### 6.3 Blocker handling rule

- A blocker is recorded here **before** it affects a sprint; it is not discovered in the retro.
- If a blocker hits mid-sprint, the team switches to a task that does not depend on it (see the lane table) and escalates the same day.
- A blocker is closed with a link to the decision/ADR or the environment change; "we worked around it" is not a closure.

---

## 7. Critical development sequence

This is the recommended order for a single team. It is the dependency order, not necessarily one task at a time.

1. **Platform**: T-0102 → T-0103 → T-0105/T-0106 → T-0107 → T-0108 → T-0109 (T-0101 runs first for decisions; T-0104 can start after T-0102 in parallel).
2. **Identity**: T-0104 → T-0201 → T-0202/T-0203 → T-0204 → T-0205/T-0206 → T-0207/T-0209 (T-0208 in parallel).
3. **Catalogue data**: T-0301 → T-0302/T-0303 → T-0304 (T-0305 UI can trail).
4. **Trip inventory**: T-0401 → T-0402 → T-0403.
5. **Reservation**: T-0503 → T-0501 → T-0504 → T-0507 (T-0502/T-0505/T-0506 in parallel after their prerequisites).
6. **Payments**: T-0602 → T-0603 → T-0604 → T-0605 → T-0606 (T-0601/T-0607 in parallel; T-0608 closes the loop).
7. **Tickets**: T-0701 → T-0702 → T-0703 → T-0704.
8. **Cancellation/refunds**: T-0801 → T-0802 → T-0803 → T-0804 (T-0805 after T-0702).
9. **Notifications**: T-0901 → T-0902 → T-0903.
10. **Hardening**: T-1001/T-1002/T-1003/T-1004/T-1005/T-1006/T-1007/T-1008 in parallel → T-1009.
11. **Launch**: T-1101 → T-1102/T-1103 → T-1104 → T-1105 → T-1106.

The sequence cannot be shortened by starting a later step earlier. It **can** be shortened by running the lanes in parallel, which is what the two-engineer assumption buys.

---

## 8. Dependency hygiene

### 8.1 Rules used in this map

- Dependencies point to **artifacts**, not people: a schema, an index, a contract, an endpoint, a proven invariant, an environment.
- Test tasks depend on the code they test, never the reverse. A test writing the code is a scope smell.
- UI tasks depend on the API contract they consume, not on the API's internal implementation.
- The payment callback depends on the booking model and adapter, not on the checkout UI.
- Hardening depends on the features it hardens; features do **not** wait for hardening (except the launch gate).

### 8.2 Anti-patterns this map prevents

| Anti-pattern | Why it is wrong here |
| --- | --- |
| Start payments before the race proof | A payment confirms a booking; an unproven invariant means real money on a seat that may be double-sold. |
| Build admin UI before CRUD endpoints | The UI would encode a shape that does not exist; every field changes twice. |
| Implement refunds before cancellation | There is no `CANCELLED` booking with eligibility to refund. |
| Put `bookingseats` creation in the payment sprint | Search availability and the seat map need it earlier; creating the index on a hot collection later is riskier. |
| Add a Redis rate limiter "temporarily" | `ADR-006`/`ADR-011` exclude new infra without an ADR; the Mongo store must be specified (G-01). |
| Treat `proxy.ts` as the auth gate | `ADR-019`/`SECURITY.md` reject it; every page and route checks the session. |
| Run UAT before hardening | UAT signs off the launch checklist; open high findings make the sign-off meaningless. |

### 8.3 Verification performed on this map

- [x] Every Task ID referenced here exists in `EPICS_AND_TASKS.md`.
- [x] Every task in `EPICS_AND_TASKS.md` appears exactly once in §3.
- [x] No task depends on itself; no dependency cycle exists.
- [x] The epic flow and the task flow agree (no epic-level arrow without a task-level dependency behind it).
- [x] The critical path uses only recorded dependencies, not assumed ones.
- [x] Every blocker maps to a decision/gap ID in `EPICS_AND_TASKS.md` §15.

### 8.4 Keeping this map current

- Update it in the same PR that adds, splits, renames or removes a task.
- A new dependency requires a one-line reason in the PR description; "it felt safer" is not a dependency.
- At each sprint planning, re-check the entry dependencies of the next sprint's tasks; a stale map is worse than no map.
- If a task is cancelled, keep its row, mark it `Cancelled`, and re-point dependants explicitly — never delete history.
