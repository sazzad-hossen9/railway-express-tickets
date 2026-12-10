# Implementation Roadmap — Railway Express

**Status:** Draft for approval · **Version:** 1.0 · **Date:** 2026-12-08
**Sequencing rule:** each phase ends with a demonstrable, tested slice; no phase starts with unresolved decisions from `DECISIONS.md §Open decisions`.

**Team assumption:** 2 full-stack engineers + 1 reviewer (part-time). Estimates are person-days (pd) and exclude waiting on external accounts. `OD-7` is closed: the two-repository split added **+1.0 pd** (Phase 0: 5 → 6 pd), so the plan total is **49 pd**.

---

## Phase 0 - Foundations (6 pd)

**Goal:** two independent repositories that build, test and deploy empty shells, with a versioned contract and the auth foundation in place.

| # | Task | Output |
| --- | --- | --- |
| 0.1 | Approve docs; close D5, D1 (sender), D2/D4, OD-1, OD-2, OD-5, OD-7 | Signed decisions |
| 0.2 | Scaffold `railway-express-tickets-client` and `railway-express-tickets-server` independently; TypeScript, ESLint/Prettier per repo | Two repos |
| 0.3 | Server `contracts/`: error enum, money utils, shared schemas (station, trip); publish pipeline | Tests + artefact |
| 0.4 | Server auth foundation: single Better Auth instance, native Mongo adapter, env schema | Unit tests |
| 0.5 | API skeleton: app factory, env validation, Mongo connections, health, error handler, request IDs, pino, **auth mount before body parser** | `/health/live` green |
| 0.6 | Web skeleton: layout, Tailwind/shadcn, API client, Better Auth React client, env | Landing page |
| 0.7 | Local infra: Docker Compose (Mongo replica set) with the server, `.env.example` in both repos | `npm run dev` works per repo |
| 0.8 | CI in both repos; contract publish job; branch protection | Green pipelines |
| 0.9 | Atlas dev cluster + client/API previews (preview auth uses the bearer fallback) | Preview URLs |

**Exit:** `lint`, `typecheck`, `test` and `build` pass locally and in CI in both repositories; both deploy to preview; the contract artefact is consumable; no business logic yet.

## Phase 1 — Identity and access (5 pd)

**Goal:** sign-up/in/out works end-to-end with roles enforced on both apps.

| # | Task | Output |
| --- | --- | --- |
| 1.1 | Mount Better Auth in Express (`toNodeHandler` at `/api/auth/*`), native Mongo adapter; no `nextCookies()` | Working sessions |
| 1.2 | Custom roles (`passenger`, `counter_staff`, `admin`) via admin plugin access control, `defaultRole: passenger` | Role on user |
| 1.3 | API-issued cross-subdomain cookie, `trustedOrigins`, credentialed CORS | Cookie shared with the client |
| 1.4 | API auth middleware + `requireRole`; CSRF origin checks | 401/403 tests |
| 1.5 | **Contract tests:** cookie attributes in the server + browser sign-in from the client origin against the localhost staging pair; production parent-domain gate in Phase 7 | CI jobs |
| 1.6 | Auth pages, validation, redirect handling, API-backed session helpers | UX |
| 1.7 | Admin user provisioning (seed script / admin endpoint), role audit | No public staff signup |
| 1.8 | Email verification + password reset via Resend (sender from D1) | Flows tested |
| 1.9 | IDOR/role matrix harness | Test skeleton |

**Exit:** passenger can register/sign in through the API; admin can create a staff user; banned user is rejected; the cookie works from the client origin to the API on the localhost pair.
**Risk:** preview environments cannot share a parent-domain cookie - previews use the bearer fallback; the production cookie is proven by the Phase 7 go-live gate.

## Phase 2 — Catalogue and search (8 pd)

**Goal:** an admin can publish a route with fares, and a guest can find trips.

| # | Task | Output |
| --- | --- | --- |
| 2.1 | Models + indexes: stations, routes, coach classes, trains, coaches, seats, schedules, fares | Migrations |
| 2.2 | Admin CRUD (stations, routes, classes, trains, coaches+seat generation) | Audited endpoints |
| 2.3 | Schedules + trip generation (idempotent, operating days, horizon D6) | Job + endpoint |
| 2.4 | Fare management + publish validation (missing fare blocks) | Guardrails |
| 2.5 | Public `GET /stations`, `/trips`, `/trips/:id` with availability snapshot | CDN-cached |
| 2.6 | Admin UI tables/forms with validation and 409 handling | Screens |
| 2.7 | Search page, results, trip detail, empty/error states | UI |
| 2.8 | Seed script (Dhaka–Chattogram + 2 routes) | Local demo data |
| 2.9 | Integration tests: route validation, generation idempotency, fare rules | CI |

**Exit:** seeded catalogue renders 3 trips for a date; running generation twice creates no duplicates; deleting a referenced station returns 409.

## Phase 3 — Seat map and booking reservation (6 pd)

**Goal:** live seat map and race-free booking creation.

| # | Task | Output |
| --- | --- | --- |
| 3.1 | `GET /trips/:id/seat-map` (derive AVAILABLE/RESERVED/BOOKED) | Endpoint |
| 3.2 | Seat map UI: grid, classes, legend, keyboard navigation, polling 15 s | Accessible component |
| 3.3 | Booking models + indexes + PNR generator | Schema |
| 3.4 | Transactional `POST /bookings` (seat reservation, limits, idempotency middleware) | Endpoint |
| 3.5 | Auth gate at checkout; client-side selection preserved through sign-in | UX |
| 3.6 | Concurrency tests I-01..I-08 + k6 seat rush | Race proof |
| 3.7 | Payment-window countdown + expiry handling in UI | UX |

**Exit:** 50 parallel booking attempts on one seat produce exactly one success and 49 clean 409s with no charge; seat map reflects reservations within 5 s; axe has no critical issues on the map.

## Phase 4 — Payments (8 pd)

**Goal:** a confirmed SSLCommerz payment in sandbox.

| # | Task | Output |
| --- | --- | --- |
| 4.1 | Passenger/contact forms, fare summary, resume flow | Checkout UI |
| 4.2 | `POST /bookings/:id/payments` + SSLCommerz adapter (init/validate) | Gateway module |
| 4.3 | Callback + IPN handler: signature, validation, idempotent confirm | Endpoint |
| 4.4 | Payment state machine + late-payment exception path | Service |
| 4.5 | Expiry sweeper (10 min) + reconciler (20 min) + lease | Jobs |
| 4.6 | Booking detail / My bookings pages with payment states | UI |
| 4.7 | Integration tests I-09..I-12, I-20..I-28 | CI |
| 4.8 | Sandbox E2E: success, fail, cancel, duplicate IPN, late IPN | Staging |

**Exit:** a sandbox card payment confirms exactly one booking and one payment; forged/duplicate callbacks change nothing; expired payment releases seats; exception path creates a refund task.

## Phase 5 — Tickets, cancellation, refunds (7 pd)

**Goal:** e-ticket, verifier, cancellation with refund recording.

| # | Task | Output |
| --- | --- | --- |
| 5.1 | Ed25519 signing keys + ticket issuance in confirm transaction | Ticket service |
| 5.2 | QR token + PDF generation (pdf-lib) | Download endpoint |
| 5.3 | Public verification endpoint + page (valid/tampered/cancelled/out-of-window) | Verifier |
| 5.4 | Cancellation service + 24 h policy + seat release | Endpoint |
| 5.5 | Admin refunds (manual, idempotent, audited) + refund queue | Admin UI |
| 5.6 | Trip cancellation (chunked, resumable) + emails | Admin flow |
| 5.7 | Email outbox + templates (confirmation, cancellation, trip cancelled) | Job |
| 5.8 | Tests: AC-30/AC-50, ticket tamper suite, trip cancel integration | CI |
| 5.9 | Staff PNR lookup + reprint | Staff view |

**Exit:** confirmed booking downloads a PDF whose QR verifies; tampering fails; cancellation 25 h/23 h behave differently; trip cancel cancels all bookings once and fills the refund queue.

## Phase 6 — Hardening (5 pd)

**Goal:** production-grade security, observability and accessibility.

| # | Task | Output |
| --- | --- | --- |
| 6.1 | Security checklist in `SECURITY.md` §13 executed | Signed checklist |
| 6.2 | Headers/CSP, cookie attributes, rate limits under load | Verified |
| 6.3 | Audit coverage on every mutation; PII redaction review | Audit tests |
| 6.4 | OpenTelemetry, dashboards, alerts per `SYSTEM_DESIGN.md §12` | Monitoring |
| 6.5 | k6 load/soak + query plan review (`explain`) | Report |
| 6.6 | axe + manual keyboard/screen-reader pass | Report |
| 6.7 | Restore drill from Atlas backup; document RTO/RPO | Runbook |
| 6.8 | Runbooks: payment exceptions, trip cancel, key rotation, session revocation | Ops docs |
| 6.9 | ZAP baseline + dependency audit clean | Report |

**Exit:** all launch checklist items pass; no high/critical security findings; p95 targets met at NFR-03 load; restore drill timed under 1 h.

## Phase 7 — Launch (4 pd)

| # | Task | Output |
| --- | --- | --- |
| 7.1 | Production Atlas (M10+, PITR), API host, domains, TLS | Infra |
| 7.2 | Production SSLCommerz credentials + IP allowlist; switch off sandbox | Gateway |
| 7.3 | Data migration/seed (real stations, routes, schedules, fares) | Catalogue |
| 7.4 | **Cookie go-live gate:** `app.` → `api.`, `__Secure-` parent-domain cookie, protected page + API call; bearer mode disabled | Gate signed |
| 7.5 | UAT script (`TESTING.md §11`) with the operator | Sign-off |
| 7.6 | Go-live: DNS, monitoring, on-call rota, status page | Live |
| 7.7 | Week-1 hypercare: funnel, payment exceptions, support queue | Report |

**Exit:** first real ticket sold, verified and (if requested) refunded in production; alerts firing correctly; no S1 incidents in week 1.

---

## Effort summary

| Phase | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | **Total** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Person-days | 6 | 5 | 8 | 6 | 8 | 7 | 5 | 4 | **49** |

49 pd is single-engineer task effort. With 2 engineers plus part-time review, the calendar in the milestones below is roughly **2× the raw effort** to absorb review cycles, external account/credential waits, UAT and contingency — i.e. **9–10 weeks**. Treat milestone dates as indicative, not commitments.

## Dependency graph

```mermaid
flowchart LR
  P0[0 Foundations] --> P1[1 Identity]
  P1 --> P2[2 Catalogue & Search]
  P2 --> P3[3 Seat map & Reservation]
  P3 --> P4[4 Payments]
  P4 --> P5[5 Tickets & Refunds]
  P5 --> P6[6 Hardening]
  P6 --> P7[7 Launch]
```

Parallelisable work: 2.6/2.7 (admin UI vs search UI), 3.2 vs 3.4 (map UI vs booking API), 5.4–5.6 (cancellation/refunds/trip cancel), 6.4 vs 6.6 (observability vs accessibility).

## Milestones

| Milestone | Week (2 devs) | Demo |
| --- | --- | --- |
| M0 Shell deployed | end W1 | health checks + auth pages |
| M1 Searchable catalogue | end W3 | seeded trips found by guests |
| M2 Race-free seat reservation | end W4 | live map + bookings under load |
| M3 Sandbox payment confirmed | end W6 | end-to-end purchase |
| M4 Ticketing + refunds | end W8 | PDF, verifier, cancellation |
| M5 Production ready | end W9 | hardening sign-off |
| M6 Live | end W10 | first real booking |

## Definition of done (every task)

1. Contract updated in the server `contracts/` source + OpenAPI regenerated + artefact republished; client version pinned.
2. Unit + integration tests written; acceptance criterion mapped.
3. Error cases return the documented code; no stack traces.
4. Audit event emitted for mutations.
5. Logs are structured and PII-free.
6. Docs updated if behaviour changed (PRD/SRS/API/BL).
7. `lint`, `typecheck`, `test`, `build` green; reviewed by a second engineer.

## Top implementation risks

| Risk | Early warning | Mitigation |
| --- | --- | --- |
| Gateway sandbox quirks (mandatory fields, callbacks) | Initiation rejected in Phase 4 | Spike the adapter in Phase 0/1, keep fixtures |
| Cookie/subdomain setup | Session works on web but not API | Preview bearer mode for previews; signed parent-domain cookie gate in `T-1101` before go-live |
| Transaction contention | `TransientTransactionError` spikes | Retry once, keep transactions short, measure in Phase 4 |
| Index drift between environments | Slow queries in staging | Migrations checked in; `explain` in Phase 6 |
| Scope creep (segment sales, counter POS) | New fields/endpoints mid-phase | ADR required before scope change |
| Manual refund backlog | Queue growth in staging tests | Refund queue dashboard + Phase 2 automation trigger |
