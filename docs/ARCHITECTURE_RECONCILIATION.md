# Architecture Reconciliation — Two Independent Projects

**Status:** Approved 2026-12-08 · **Last updated:** 2026-12-10
**Outcome:** The existing documents were reconciled to the confirmed architecture on 2026-12-08; see §13 for the change log. Decision closures on 2026-12-10 (`D2`, `D4`, `D5`, `OD-1`, `OD-3`, `OD-5`, `OD-7`) are reflected in the tables and effort figures below. The analysis is kept as the rationale and audit trail.
**Trigger:** Confirmed decision to replace the monorepo with two independent repositories, and to host Better Auth inside the Express API instead of Next.js.
**Scope:** Documentation and architecture reconciliation only. No application code, dependencies or infrastructure were created or changed.

> This document does not overwrite any existing decision. It lists the conflicts, proposes resolutions, and waits for explicit approval before any existing document is edited.

---

## 1. What was inspected

| Item | Result |
| --- | --- |
| `E:\projects\railway-express-tickets` | Exists. Contains only `docs/` and `AGENTS.md`. Branch `master`, no Git remote configured. |
| `railway-express-tickets-client` | **Does not exist** anywhere under `E:\` (searched depth 2). |
| `railway-express-tickets-server` | **Does not exist** anywhere under `E:\` (searched depth 2). |
| Git history | One commit: `358e6cb project requirement and architecture discovary`. |
| Working tree | Three untracked planning files: `EPICS_AND_TASKS.md`, `SPRINT_PLAN.md`, `DEPENDENCY_MAP.md`. Nothing else modified. |
| Documents read | PRD, SRS, SYSTEM_DESIGN, DATABASE_DESIGN, API_SPECIFICATION, BUSINESS_LOGIC, SECURITY, TESTING, IMPLEMENTATION_ROADMAP, DECISIONS, AGENTS, plus the three planning files. |

**Finding:** there is nothing to "inspect" for the two projects yet. There is also no repository that currently holds them. The existing repository is a planning/documentation repository; it is not one of the two application repositories.

---

## 2. Confirmed target architecture (normative summary)

1. Two independent repositories, each with its own `package.json`, lockfile, CI, environment and deployment.
2. Client: Next.js 16 App Router, TypeScript, Tailwind, shadcn/ui, Better Auth React client.
3. Server: Node.js 22+, Express 5, TypeScript, MongoDB 7 replica set, Mongoose, Better Auth server.
4. Better Auth is the only auth system. The **server** hosts the single Better Auth instance via `toNodeHandler` under `/api/auth/*`.
5. Next must not host a Better Auth server instance and must not access MongoDB.
6. Roles: `passenger`, `counter_staff`, `admin`; assigned server-side only.
7. Session shared through a parent-domain cookie (`app.example.com` ↔ `api.example.com`), HttpOnly/Secure, explicit trusted origins, credentialed CORS, Origin/Fetch-Metadata checks.
8. SSLCommerz remains server-only.
9. Resend is the transactional email provider, server-only.
10. Contracts are distributed between repositories by a documented mechanism, not by workspace packages.
11. `proxy.ts` remains an optimistic navigation aid, never an authorization layer.

---

## 3. Conflict register

Severity reflects risk to security or to the plan, not document tidiness.

| ID | Location | Existing statement | Conflict | Proposed resolution | Severity |
| --- | --- | --- | --- | --- | --- |
| C-01 | `DECISIONS.md` ADR-001 | One repository, npm workspaces `apps/web`, `apps/api`, `packages/*` | Directly contradicts two independent repositories | Supersede ADR-001 with a new ADR for two repositories (keep ADR-001 text, mark `Superseded by ADR-023`) | High |
| C-02 | `DECISIONS.md` ADR-002 | Next mounts Better Auth; shared `packages/auth-config`; API builds the same instance | Contradicts "server hosts the only Better Auth instance" | Supersede ADR-002: API is the sole issuer; Next uses the React client only; no shared auth config package | High |
| C-03 | `DECISIONS.md` ADR-022 | "the only shared surface is `packages/contracts` and the auth secret" | No shared package; auth secret becomes server-only | Amend ADR-022: shared surface is the HTTP/OpenAPI contract plus a versioned contract artefact; secret only on server | High |
| C-04 | `DECISIONS.md` ADR-014 | `packages/contracts` is the source of truth | Path and consumption model no longer valid | Amend ADR-014 to a server-owned contract source with a published artefact and OpenAPI | High |
| C-05 | `SYSTEM_DESIGN.md` §1 diagram, §1.2, §2 | `apps/web` contains the Better Auth handler; monorepo; web → auth-config | Architecture diagram and dependency arrows are wrong | Redraw: `client → API /api/auth/*`; `API → Mongo`; remove web→auth and web→DB edges | High |
| C-06 | `SYSTEM_DESIGN.md` §3.1 | `app/api/auth/[...all]/route.ts`, `lib/auth.ts` (`createAuth()`), `packages/auth-config` | Next no longer hosts auth routes or a server auth instance | Remove both entries; add `lib/auth-client.ts`; session helpers call the API | High |
| C-07 | `SYSTEM_DESIGN.md` §4.1–4.3 | Middleware chain has body parser before auth; auth slot only for `/api/v1` | Better Auth must receive the unparsed body; auth mount must precede `express.json()` and must not pass through the API CSRF/validation slots | Document a separate mount order: requestId → logger → helmet → CORS → **`/api/auth/*` toNodeHandler** → body parser → v1 chain | High |
| C-08 | `SECURITY.md` §3.1 | Plugins include `nextCookies()`; `trustedOrigins` is the web origin | `nextCookies()` is Next-specific and must not run in Express | Replace with server plugin list (`admin`, optional `twoFactor`); keep `trustedOrigins` = web origin(s) | High |
| C-09 | `SECURITY.md` §5 | "The Next app is the auth issuer"; API rebuilds the same config | Issuer and verification model reversed | Rewrite: API issues and verifies; Next forwards the cookie and never verifies locally | High |
| C-10 | `SECURITY.md` §6 | CORS allowlist `https://app.<domain>` | Still correct, but must also cover Better Auth admin endpoints and exposed rate-limit headers | Keep allowlist; add `exposedHeaders`, preflight rules, and "auth routes are CORS-enabled but not API-CSRF-wrapped" | Medium |
| C-11 | `API_SPECIFICATION.md` §header | "Auth server: `https://app.example.com/api/auth/*`" | Wrong host | Change to `https://api.example.com/api/auth/*`; state that auth paths are outside `/api/v1` | High |
| C-12 | `API_SPECIFICATION.md` §1 and §3.3 | Cookie "on the parent domain"; admin plugin "from the web origin" | Text remains valid but implies web-hosted auth | Clarify: cookie is set by `api.` on the parent domain; admin calls originate from the web origin but target `api.` | Low |
| C-13 | `DATABASE_DESIGN.md` §5 | Auth adapter shares the database but not the Mongoose connection | Still true, but the adapter now lives in the API process | Restate ownership: both drivers run in the server; client has no driver, URI or secret | Medium |
| C-14 | `DATABASE_DESIGN.md` §5 | `bookings.userId` references "Better Auth's `user._id` string" | Adapter ID representation (ObjectId vs string) is unverified and affects indexes and DTOs | Open decision OD-4: confirm adapter ID type against the installed version; store one representation, convert at the boundary | High |
| C-15 | `DATABASE_DESIGN.md` §5 | Index/collection ownership implied by adapter | Two adapters can create indexes; production `autoIndex` is off | Define auth index ownership (adapter startup vs explicit migration) and runbook | Medium |
| C-16 | `IMPLEMENTATION_ROADMAP.md` Phase 0.2–0.4 | Scaffold workspaces, `packages/contracts`, `packages/auth-config` | Tasks no longer match the repository model | Rewrite Phase 0: two repo scaffolds, contract artefact, server auth foundation | High |
| C-17 | `IMPLEMENTATION_ROADMAP.md` Phase 1.1, 1.3, 1.5 | Mount in Next; web-issued cookie; cookie contract test web→API | Direction reversed | Rewrite: mount in Express; API-issued cookie; test cookie attributes plus a browser E2E from the client origin | High |
| C-18 | `AGENTS.md` §1, §4, §6 | Monorepo paths, one Better Auth config in `packages/auth-config`, root `npm run` loop | Agent instructions would send future work into the wrong architecture | Update repo layout, auth ownership, verification commands (per repo), and contract rules | High |
| C-19 | `AGENTS.md` §8 | "Better Auth + Mongoose: Mongo adapter accepts a native `Db` … Transactions require `client`" | Still valid, but the instance location is wrong | Keep the trap; add "instance lives in the API; Next has no auth server and no DB access" | Medium |
| C-20 | `TESTING.md` §coverage and §integration | Coverage paths `apps/api/src`, `apps/web`; "sign in on the web app, replay cookie against API" | Paths and issuer direction changed | Update paths; split tests: server asserts cookie attributes and session verification; client Playwright proves the real cross-origin flow | Medium |
| C-21 | `EPICS_AND_TASKS.md` EP-01 | T-0102 monorepo, T-0103 `packages/contracts`, T-0104 shared `createAuth()`, DoD "consumed by both apps" | Four tasks and the epic DoD are invalid | Rewrite EP-01 tasks and DoD; keep IDs stable and change titles/scope | High |
| C-22 | `EPICS_AND_TASKS.md` EP-02 | T-0201 "Mount Better Auth in Next"; T-0205 web→API cookie test; T-0201 depends on T-0106 | Wrong mount target and dependency edges | Rewrite T-0201, T-0203, T-0205, T-0206; change T-0201 dependency to T-0104 + T-0105 | High |
| C-23 | `SPRINT_PLAN.md` S1/S2 | "npm-workspaces monorepo"; "Better Auth mounted in Next"; "Web→API cookie contract test" | Deliverables cannot be demonstrated | Rewrite S1/S2 deliverables, acceptance and risks; keep the same task IDs | High |
| C-24 | `DEPENDENCY_MAP.md` | Diagram and rows for T-0102/T-0104/T-0201/T-0205 | Edges encode the monorepo and Next issuer | Update labels and edges; critical path changes at the auth node | Medium |
| C-25 | `SYSTEM_DESIGN.md` §10 | `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` listed for `web` | Client must not hold DB URI or auth secret | Remove DB/secret from client env; client keeps only `NEXT_PUBLIC_API_URL` and display config | High |
| C-26 | `DECISIONS.md` D1 / `PRD.md` Q4 | Email provider undecided | Resend is now confirmed | Close the provider half of D1; keep the sender domain/plan open as D1 | Low |
| C-27 | `API_SPECIFICATION.md` / `SECURITY.md` | Rate-limit storage not defined; docs assume shared limiter | Auth rate limits now also run on the API | Keep G-01 open; the decision must cover both API and Better Auth storage | Medium |
| C-28 | Repository topology | Docs assume the app lives in this repository | This repository is planning-only and has no remote | Decide the role of this repository (OD-6); recommend it remains the planning/docs hub with links from both app repos | Medium |
| C-29 | `SRS.md` §200 | "Zod schemas in `packages/contracts`" | Path only | Change to the distributed contract package name | Low |
| C-30 | `PRD.md` §8 / NFRs | No architectural conflict found | — | No change beyond closing Q4 | None |

---

## 4. Target repository topology

Recommendation: **three Git repositories, two applications**.

| Repository | Role | Contents |
| --- | --- | --- |
| `railway-express-tickets` (existing) | Planning and architecture source of truth | `docs/`, `AGENTS.md`; no application code |
| `railway-express-tickets-client` | Next.js application | UI, auth client, API client, E2E tests |
| `railway-express-tickets-server` | Express application and contract source | API, auth server, DB, jobs, contract artefact, integration tests |

If a third repository is not acceptable, the fallback is to keep `docs/` in the server repository. That weakens documentation ownership because the client repo would have no local architecture docs. **OD-6** needs a decision.

### 4.1 Client structure

```
railway-express-tickets-client/
├─ app/
│  ├─ layout.tsx
│  ├─ page.tsx                         # search landing
│  ├─ (public)/
│  │  ├─ trips/[tripId]/page.tsx
│  │  └─ verify/page.tsx              # token read from URL fragment
│  ├─ (auth)/
│  │  ├─ sign-in/page.tsx
│  │  ├─ sign-up/page.tsx
│  │  ├─ forgot-password/page.tsx
│  │  └─ reset-password/page.tsx
│  ├─ (passenger)/account/
│  │  ├─ bookings/page.tsx
│  │  ├─ bookings/[id]/page.tsx
│  │  └─ bookings/[id]/checkout/page.tsx
│  ├─ (admin)/admin/
│  │  ├─ stations|routes|trains|schedules|trips|fares/page.tsx
│  │  ├─ bookings/page.tsx
│  │  └─ refunds/page.tsx
│  └─ (staff)/staff/bookings/page.tsx
├─ components/
│  ├─ ui/                              # shadcn primitives
│  ├─ seat-map/
│  └─ booking/
├─ lib/
│  ├─ api/client.ts                    # fetch, credentials: "include"
│  ├─ api/server.ts                    # RSC fetch, forwards Cookie
│  ├─ auth-client.ts                   # createAuthClient + adminClient
│  ├─ session.ts                       # requireSession / requireRole via API
│  ├─ redirect.ts                      # same-origin redirectTo validation
│  └─ format.ts                        # BDT + Asia/Dhaka
├─ proxy.ts                            # optimistic cookie-presence redirect only
├─ public/
├─ tests/
│  ├─ e2e/
│  └─ unit/
├─ .env.example
├─ next.config.ts
├─ tsconfig.json
├─ eslint.config.mjs
└─ package.json
```

Explicitly absent: `app/api/auth/**`, any Mongo driver, any auth secret, any S3/SMTP/gateway credential.

### 4.2 Server structure

```
railway-express-tickets-server/
├─ src/
│  ├─ index.ts                         # listen, graceful shutdown
│  ├─ app.ts                           # testable app factory + mount order
│  ├─ config/env.ts
│  ├─ db/
│  │  ├─ mongoose.ts                   # domain connection
│  │  └─ mongo-client.ts               # native client for Better Auth adapter
│  ├─ auth/
│  │  ├─ auth.ts                       # single Better Auth instance
│  │  ├─ handler.ts                    # toNodeHandler mount at /api/auth/*
│  │  ├─ session.ts                    # getSession + requireRole helpers
│  │  └─ emails.ts                     # Resend callbacks (verify, reset)
│  ├─ http/
│  │  ├─ middleware/
│  │  │  ├─ request-id.ts
│  │  │  ├─ logger.ts
│  │  │  ├─ security.ts
│  │  │  ├─ cors.ts
│  │  │  ├─ csrf.ts
│  │  │  ├─ rate-limit.ts
│  │  │  ├─ idempotency.ts
│  │  │  ├─ validate.ts
│  │  │  └─ error-handler.ts
│  │  └─ router.ts                     # /api/v1
│  ├─ modules/
│  │  ├─ catalog/
│  │  ├─ inventory/
│  │  ├─ booking/
│  │  ├─ payment/
│  │  ├─ ticket/
│  │  ├─ admin/
│  │  ├─ audit/
│  │  └─ me/
│  ├─ jobs/
│  ├─ infra/
│  │  ├─ sslcommerz/
│  │  ├─ mail/                         # Resend adapter
│  │  ├─ logger/
│  │  ├─ lease/
│  │  ├─ clock/
│  │  └─ ticket-signer/
│  └─ shared/
├─ contracts/                          # contract source; published artefact (OD-1)
├─ migrations/
├─ tests/
│  ├─ unit/
│  ├─ integration/
│  └─ contract/
├─ docker-compose.yml                  # Mongo 7 single-node replica set
├─ .env.example
├─ tsconfig.json
├─ eslint.config.mjs
└─ package.json
```

No `next` dependency, no React, no browser code in the server.

---

## 5. Better Auth integration and session sharing

### 5.1 Server integration

- One instance, created in `src/auth/auth.ts` with the official MongoDB adapter and a native `MongoClient`.
- Mounted before the JSON body parser:
  - `app.all("/api/auth/*splat", toNodeHandler(auth))` (Express 5 named wildcard; confirm exact syntax against the installed version).
  - The auth mount is outside `/api/v1`, so API idempotency, validation and CSRF middleware do not wrap it. Better Auth performs its own origin checks.
- CORS runs **before** the auth mount so preflight and credentialed requests work for `/api/auth/*` too.
- Session verification in API middleware: `auth.api.getSession({ headers: fromNodeHeaders(req.headers) })`, parsed once per request.
- `baseURL` is the public API origin (`https://api.example.com`), default `basePath` `/api/auth`.
- Do **not** include `nextCookies()`. Use `admin()` and optionally `twoFactor()`.
- `trustedOrigins` contains the client origin(s) only.
- Better Auth admin endpoints (`/api/auth/admin/*`) are exposed on the API host and are therefore public-endpoint security scope: role checks, rate limits, MFA decision, audit.

### 5.2 Client integration

- `createAuthClient({ baseURL: NEXT_PUBLIC_API_URL })` from `better-auth/react`, with `adminClient()` where needed.
- The browser calls `/api/auth/*` on the API host directly with credentials.
- Next server components never call Better Auth locally. They call an API endpoint with the forwarded cookie:
  - `GET /api/v1/me` for identity + role (preferred single hop), or
  - `GET /api/auth/get-session` when only auth state is needed.
- `proxy.ts` checks only for the presence of the session cookie (`better-auth.session_token` or its `__Secure-` variant) to redirect early. It never decides authorization or role.

### 5.3 Session flow

```mermaid
sequenceDiagram
  participant B as Browser (app.example.com)
  participant A as Express API (api.example.com)
  participant M as MongoDB
  participant N as Next server (RSC)

  B->>A: POST /api/auth/sign-in/email (Origin: app)
  A->>A: trustedOrigins + credential check
  A->>M: create session
  A-->>B: Set-Cookie Domain=.example.com; HttpOnly; Secure; SameSite=Lax
  B->>A: POST /api/v1/bookings (cookie, Origin: app)
  A->>A: getSession + requireRole + CSRF origin check
  A-->>B: 201
  B->>N: GET /account/bookings (cookie)
  N->>A: GET /api/v1/me (forwarded Cookie, no secret)
  A-->>N: { id, role }
  N-->>B: rendered page (no-store)
```

Key property: the client never holds `BETTER_AUTH_SECRET` and never verifies a session cryptographically. Verification has exactly one implementation, in the API.

### 5.4 Cookie and origin configuration

| Setting | Local development | Production |
| --- | --- | --- |
| Client origin | `http://localhost:3000` | `https://app.example.com` |
| API origin | `http://localhost:4000` | `https://api.example.com` |
| Cookie `Domain` | unset (host-only `localhost`) | `.example.com` |
| `crossSubDomainCookies` | disabled | enabled, domain `.example.com` |
| `Secure` | false (HTTP localhost) | true |
| `HttpOnly` | true | true |
| `SameSite` | `Lax` | `Lax` |
| Cookie prefix | none | `__Secure-` (automatic with secure cookies) |
| `trustedOrigins` | `http://localhost:3000` | `https://app.example.com` |
| CORS origin | `http://localhost:3000` | `https://app.example.com` |
| `BETTER_AUTH_URL` | `http://localhost:4000` | `https://api.example.com` |
| DB URI / auth secret on client | none | none |

Notes:
- Local ports share the `localhost` host, so a host-only cookie works across `:3000` and `:4000` without a domain attribute.
- `SameSite=Lax` is sufficient because `app.` and `api.` are same-site (same registrable domain). `SameSite=None` is **not** the answer. Where a shared parent domain does not exist (previews), use the preview-only `bearer()` fallback rather than weakening cookies; production is gated by `T-1101`.
- `__Host-` cannot be used with a parent-domain cookie.
- `proxy.ts` must tolerate cookie chunking (`.0`, `.1` suffixes) if large sessions are chunked; verify against the installed version.

---

## 6. Database ownership and adapter responsibilities

| Data | Owner | Driver | Notes |
| --- | --- | --- | --- |
| `user`, `session`, `account`, `verification`, auth `rateLimit` | Better Auth | Native `MongoClient` via `@better-auth/mongo-adapter` | Schema owned by the adapter; no Mongoose models |
| Stations, routes, trains, coaches, seats, schedules, fares, trips | Domain modules | Mongoose | Migrations + indexes owned by the server |
| Bookings, booking seats, payments, refunds, tickets, audit, outbox, idempotency, jobs | Domain modules | Mongoose | Transactions only on this connection |
| Client | None | None | No URI, no driver, no secret |

Rules:

1. One database, two drivers in one process. This is required because the adapter does not accept Mongoose models and cross-database transactions are not available.
2. Never mix Better Auth calls and domain writes inside one transaction. Provisioning is: create auth user → write domain audit/profile → compensate on failure.
3. Domain services read identity from the verified session, not by joining auth collections. If a display name is needed, copy the minimum into the domain record (already the pattern for bookings).
4. Auth collection indexes are owned by Better Auth or by an explicit startup/migration script — not by Mongoose. Production keeps `autoIndex: false` for domain models.
5. `userId` representation must be consistent (OD-4). Either store the hex string or `ObjectId`; do not mix. Indexes and DTO mapping depend on this.
6. Backups and restore drills cover the whole database, including auth collections.

---

## 7. Shared API contract distribution

### 7.1 Options

| Option | How it works | Pros | Cons |
| --- | --- | --- | --- |
| A. Versioned private package (recommended) | Server repo builds and publishes `@railway-express/contracts` (Zod schemas, inferred types, error enum, money helpers) to GitHub Packages on release; client pins an exact version | Runtime validation and types identical on both sides; one source of truth; no codegen drift | Publish pipeline and registry token; release coordination; version skew after breaking changes; server should not consume its own published copy |
| B. OpenAPI artefact + generated client types | Server generates `openapi.json` from Zod and publishes it; client runs `openapi-typescript` at a pinned version | Language-neutral, API-first; no private package write access; smaller client dependency | Types only; no client Zod validation; error enums/constants duplicated or generated; codegen step and spec-quality gate |
| C. Dedicated contracts repository | Third repo with the Zod package, consumed by both apps | Clean ownership; no circular dependency; independent versioning | Third CI and repository; more coordination than a two-app project needs |
| D. Git submodule/subtree | Share source directly | No registry | Poor DX, CI friction, easy to forget updates — rejected |
| E. Copy types per repo | Manual duplication | None | Guaranteed drift — rejected |

### 7.2 Recommendation

Adopt **Option A**, with **Option B** as the documented fallback if a private registry is unavailable.

- Server remains the source of truth: Zod schemas live under `contracts/` in the server repo and are also used by the server itself.
- On a release tag, CI builds and publishes the package and the generated `openapi.json` from the same commit.
- Client pins an exact version (Renovate proposes upgrades). Breaking changes require a major version and a server-first rollout.
- Even with A, generate and diff OpenAPI in the server pipeline; it remains the public wire contract and the client-side documentation source.
- Package contents: error code enum, money helpers, request/response schemas, inferred types, pagination helpers. No server-only logic, no secrets, no Mongoose types.
- Versioning: package semver is independent of `/api/v1`; additive fields are minor, removals/renames are major. Client CI fails on a major mismatch.

**OD-1 is closed** (versioned private package), so `T-0103` can start once `T-0102` is done.

### 7.3 Compatibility rules

- Server deploys before client for additive changes.
- Client deploys before server for removals, or the server keeps a deprecation window.
- Unknown response keys are ignored by the client; unknown request keys are stripped by Zod.
- The contract test suite in the server repository parses every documented example.

---

## 8. Security risk register

| ID | Risk | Impact | Mitigation | Residual |
| --- | --- | --- | --- | --- |
| R-01 | Parent-domain cookie set by any subdomain (cookie tossing, subdomain takeover) | Session fixation / account takeover | Strict subdomain inventory, `__Secure-` prefix, HTTPS-only, DNS takeover monitoring, no untrusted subdomains on the parent | Medium |
| R-02 | CORS misconfiguration with credentials | Cross-site data theft | Exact origin allowlist, no reflection, no wildcard, `Vary: Origin`, preflight tests | Low |
| R-03 | CSRF between same-site subdomains (SameSite does not protect) | Unauthorized booking/cancel/admin action | Mandatory Origin + `Sec-Fetch-Site` checks on `/api/v1` mutations; Better Auth trusted origins on `/api/auth/*` | Low |
| R-04 | Next guards depend on API availability | Pages may render as guest or error during outage; fail-open if coded carelessly | `requireSession` fails closed; explicit timeout; never treat fetch failure as authenticated; no cached auth responses | Medium |
| R-05 | Preview deployments on unrelated domains cannot share cookies | Auth broken in preview; temptation to disable SameSite/CSRF | Previews use the `bearer()` fallback in a preview-only mode; production keeps cookies only; the parent-domain cookie is gated at go-live (`T-1101`) | High |
| R-06 | Auth secret or DB URI accidentally added to client env | Full auth/DB compromise | Separate env schemas; client env allows only `NEXT_PUBLIC_*` API URL; CI secret scan and env review | Low |
| R-07 | Multi-instance rate limiting on API and auth endpoints | Credential stuffing / booking flood | Shared limiter store; decision must cover Better Auth storage too (G-01) | High |
| R-08 | Contract version skew between repos | Runtime type errors, rejected payloads | Exact pin, compatibility rules, deploy order, contract tests | Medium |
| R-09 | `userId` type mismatch (ObjectId vs string) | Broken lookups/indexes, IDOR-adjacent bugs | OD-2; single conversion boundary; tests on both representations | Medium |
| R-10 | Resend deliverability and PII leakage | Reset/verification failures; privacy breach | Verified sender domain, SPF/DKIM/DMARC, no PII in logs/URLs, token in fragment/post body | Medium |
| R-11 | Express 5 mounting/body-parser mistakes with Better Auth | Auth endpoints return 400/404; cookies not set | Mount before JSON parser; correct wildcard; integration test for sign-in; verify against installed version | Medium |
| R-12 | Two pipelines drift (Node, TypeScript, lint, package manager) | Inconsistent behaviour | Shared documented version matrix and `.nvmrc`; identical strict configs; Renovate | Low |
| R-13 | Auth indexes missing in production (`autoIndex` off) | Slow sessions, duplicate risk where uniqueness is expected | Explicit index step in deploy runbook; health check for adapter connectivity | Medium |
| R-14 | Public admin endpoints without MFA | Admin takeover | D2/D4 decision; rate limits; audit; session revocation; IP allowlist as fallback | High |

Additional controls already documented and unchanged: server-only SSLCommerz credentials, `val_id` validation, integer poisha, partial unique index on `bookingseats`, idempotent transitions, 404 on ownership failure, Ed25519 tickets.

---

## 9. Open decisions

Existing IDs are preserved. New items are prefixed `OD-` to avoid renumbering `DECISIONS.md`.

| ID | Decision | Why it blocks | Proposed default |
| --- | --- | --- | --- |
| D5 | Final parent domain and cookie prefix | Cookie domain, CORS, trusted origins | **Closed 2026-12-10:** `example.com` placeholder, `app.` + `api.`, `__Secure-` |
| D1 (remainder) | Resend sender domain and plan | Verification/reset deliverability | Verified subdomain, e.g. `mail.example.com` |
| D2/D4 | Admin/staff MFA vs IP allowlist | Auth epic acceptance and launch checklist | **Closed 2026-12-10:** TOTP for admin; recommended for staff |
| G-01 | Rate-limit storage | Shared limiter across instances; now includes auth | MongoDB-backed store or approved alternative |
| OD-1 | Contract distribution mechanism | T-0103, client build, CI | **Closed 2026-12-08:** versioned private package |
| OD-2 | Adapter user ID representation | `bookings.userId`, indexes, DTOs | Follow adapter output; convert once at the boundary |
| OD-3 | Auth index ownership in production | Deploy runbook | **Closed 2026-12-10:** explicit migration, verified by `/health/ready` |
| OD-4 | Next guard endpoint (`/api/v1/me` vs `/api/auth/get-session`) | T-0206 session helper | `/api/v1/me` (single hop, includes role) |
| OD-5 | Staging/preview domain strategy | R-05, E2E cookie tests | **Closed 2026-12-10:** Vercel preview + API preview, bearer fallback |
| OD-6 | Role of this planning repository | Where docs live; repo creation | Keep as planning hub, link from both apps |
| OD-7 | Effort re-baseline after two-repo split | Plan integrity | **Closed 2026-12-10:** +1.0 pd; total 49.0 pd |

---

## 10. Impact on the approved plan

### 10.1 Task changes (IDs preserved)

| Task | Current | Required change |
| --- | --- | --- |
| T-0102 | Scaffold npm workspaces monorepo | Scaffold two independent repositories; no workspace manifest |
| T-0103 | `packages/contracts` foundation | Server-owned contract source + publish pipeline (OD-1) |
| T-0104 | Shared `createAuth()` package | Server auth foundation: instance, native adapter, env schema |
| T-0105 | API skeleton | Add mount order: auth handler before body parser; CORS before auth |
| T-0106 | Web skeleton | Remove auth server config; add auth client and API-only session helpers |
| T-0107 | Local infrastructure | Compose lives with the server; client only needs an API URL |
| T-0108 | CI pipeline | Two pipelines + contract package publish; server integration job |
| T-0109 | Dev/preview environments | Two previews; preview-only bearer fallback; production cookie gated in T-1101 |
| T-0201 | Mount Better Auth in Next | Mount in Express with `toNodeHandler`; remove `nextCookies()` |
| T-0203 | Cross-subdomain cookies, CORS | Server-side cookie/origin config; client base URL; auth-endpoint CORS |
| T-0205 | Web→API cookie contract test | Server cookie-attribute tests + client browser E2E from the web origin |
| T-0206 | Auth pages, `/me`, session helpers | Helpers call the API; `proxy.ts` cookie-presence only |
| T-0208 | Email verification and reset | Resend callbacks in the server; redirect allowlist |
| EP-01/EP-02 DoD | Shared packages consumed by both apps | Contract artefact pinned by client; no shared config package |

### 10.2 Dependency changes

- `T-0201` no longer depends on `T-0106`; it depends on `T-0104` + `T-0105`.
- `T-0106` depends on `T-0102` + `T-0103` (contract artefact available).
- `T-0205` moves conceptually: server-side attribute tests can run before the client exists; the browser E2E depends on `T-0106`, `T-0201`, `T-0203`.
- The critical path through EP-01/EP-02 is unchanged in shape but the auth node moves inside the server.

### 10.3 Effort

`OD-7` is closed: **+1.0 pd**, applied as `T-0102` +0.5 and `T-0108` +0.5. The plan total is **49.0 pd**, Phase 0 is 6 pd and Sprint 1 is 6.0 pd. The second scaffold, the second pipeline and contract publication are the cost; the preview strategy (`OD-5`) removed the staging-domain work, so the higher +1.5 pd option was not needed.

---

## 11. Next steps (status)

Approved and executed in the 2026-12-08 reconciliation:

1. ADR-001 and ADR-002 were superseded; ADR-023 and ADR-024 were added; ADR-014 and ADR-022 were amended.
2. `OD-1`, `OD-3`, `OD-5`, `OD-7`, `D2`, `D4` and `D5` are closed. Still open: `D1` (Resend sender domain), `D3`, `D6`, `D7`, `G-01`, `OD-2` (confirmed empirically at install), and the `OD-4`/`OD-6` defaults.
3. The existing documents listed in §13 were updated in one change.
4. Creating the two repositories and scaffolding remains a **separate, explicitly approved step**. No code exists.
5. Committed as `652eb0a`; `docs.zip` is untracked and archive types are ignored.

No dependency was installed and no application code was written.

---

## 12. Assumptions in this analysis

- Better Auth 1.7 exposes `toNodeHandler` and `fromNodeHeaders` for Express, and the MongoDB adapter accepts a native `Db`/`MongoClient` (consistent with `AGENTS.md` §8).
- Express 5 is used, so route wildcard syntax must be confirmed against the installed version.
- `app.` and `api.` share a registrable parent domain in production.
- The client is public and unauthenticated visitors can browse catalogue and search endpoints.
- Resend is acceptable for verification, reset and booking email; the outbox pattern remains for booking notifications.
- This planning repository remains the documentation authority unless `OD-6` decides otherwise.

---

## 13. Reconciliation change log (2026-12-08)

| File | Change |
| --- | --- |
| `AGENTS.md` | Two-repository layout, API-hosted auth, server-only secrets, per-repo verification loop, new traps and decisions |
| `DECISIONS.md` | ADR-001/002 superseded; ADR-023/024 added; ADR-014/022 amended; D1 provider closed; `OD-1`–`OD-7` added; `OD-1` closed (private contract package) |
| `SYSTEM_DESIGN.md` | Diagram, repository layout, client/server trees, middleware order, env matrix, risk table |
| `SECURITY.md` | Auth placement/plugins, session verification, CSRF/CORS/mount order, launch checklist |
| `API_SPECIFICATION.md` | Auth host, contract governance, admin plugin host, cookie wording |
| `DATABASE_DESIGN.md` | Auth collections owned by the server; two-driver rules; ID/index open decisions |
| `IMPLEMENTATION_ROADMAP.md` | Phase 0/1 tasks and exit criteria; provisional estimate note |
| `TESTING.md` | Coverage paths, contract consumer tests, split session-sharing tests |
| `EPICS_AND_TASKS.md` | EP-01/EP-02 tasks, dependencies and DoD; effort re-baseline applied (49 pd) |
| `SPRINT_PLAN.md` | Sprint 1/2 deliverables, prerequisites, acceptance and risks; OD blocker table |
| `DEPENDENCY_MAP.md` | Task labels, dependency edges, blockers and sequence |
| `PRD.md` | Q4 narrowed to the Resend sender domain |
| `SRS.md` | Contract source path |
| `ARCHITECTURE_RECONCILIATION.md` | This document; status and change log |

**Not changed:** product scope, business rules, payment verification, seat-uniqueness invariant, or the milestone list. The plan total moved from 48.0 to 49.0 pd under `OD-7`, with the delta itemised in `EPICS_AND_TASKS.md` rather than spread across unrelated tasks.

### 13.1 Decision closures (2026-12-10)

| Decision | Resolution | Files touched |
| --- | --- | --- |
| `D5` | `example.com` placeholder, `app.`/`api.`, `__Secure-` prefix | DECISIONS, SYSTEM_DESIGN §10, SECURITY, SPRINT_PLAN |
| `D2` / `D4` | TOTP for admin; recommended for staff | DECISIONS, SECURITY |
| `OD-3` | Explicit migration owns auth indexes; `/health/ready` verifies | DECISIONS, DATABASE_DESIGN, EPICS T-0105 |
| `OD-5` | Vercel preview + separate API preview, preview-only bearer fallback; production cookie gated in `T-1101` | DECISIONS, EPICS T-0109/T-0205/T-1101, SECURITY, TESTING, SPRINT_PLAN, DEPENDENCY_MAP |
| `OD-7` | +1.0 pd; total 49.0 pd, Phase 0 6 pd, Sprint 1 6.0 pd | DECISIONS, EPICS, SPRINT_PLAN, ROADMAP, DEPENDENCY_MAP, AGENTS |

Still open after this pass: `D1` (sender domain), `D3`, `D6`, `D7`, `G-01`, `OD-2` (confirmed at install), and the `OD-4`/`OD-6` defaults.
