# Epics and Tasks — Railway Express

**Status:** Draft for approval · **Version:** 1.2 (decisions closed, 49 pd) · **Date:** 2026-12-10
**Derived from:** `PRD.md`, `SRS.md`, `SYSTEM_DESIGN.md`, `DATABASE_DESIGN.md`, `API_SPECIFICATION.md`, `BUSINESS_LOGIC.md`, `SECURITY.md`, `TESTING.md`, `IMPLEMENTATION_ROADMAP.md`, `DECISIONS.md`
**Companion docs:** `SPRINT_PLAN.md` (when), `DEPENDENCY_MAP.md` (order and blockers)

---

## 1. How to read this document

This is the **work breakdown** of the MVP described in `docs/`. It does not add product scope and does not change any business rule. Every task traces back to a document requirement.

| Term | Meaning here |
| --- | --- |
| **Epic** | A coherent area of work that ends in a demonstrable outcome. |
| **Task** | One reviewable unit of work, small enough to finish inside a sprint. |
| **pd** | Person-days, matching the unit used in `IMPLEMENTATION_ROADMAP.md`. Story points are intentionally not used: the roadmap is person-day based, and two scales would drift. |
| **Workstream** | `Platform`, `DB`, `BE` (backend), `FE` (frontend), `AUTH`, `SEC`, `TEST`, `OPS`, `DOCS`. |
| **Priority** | `High` = MVP critical path or `Must` requirement; `Medium` = `Should` requirement or launch quality; `Low` = optional / feature-flagged, can slip without blocking the MVP. |

### 1.1 ID conventions

- Epic IDs: `EP-01` … `EP-11` — unique, never reused.
- Task IDs: `T-<epic><nn>` — e.g. `T-0504` is Epic 5, task 04. Unique, never reused.
- User story IDs: `US-<epic><nn>`.
- Gap IDs (`G-xx`), open decisions (`D1`…`D7`) and reconciliation decisions (`OD-1`…`OD-7`) are defined in §9 and `DECISIONS.md`.

### 1.2 Estimation rules

- Estimates are **task effort for one engineer**, including tests for that task but excluding review time and waiting on external accounts.
- Epic totals sum to **49 pd**: the pre-reconciliation baseline was 48 pd, and `OD-7` added **+1.0 pd** for the second repository and its CI (T-0102 +0.5, T-0108 +0.5). The figures now match `IMPLEMENTATION_ROADMAP.md` and `SPRINT_PLAN.md`.
- Re-estimate at sprint planning; an estimate change must not change scope silently. If a task grows beyond ~2 pd, split it and add the new ID here first.
- Anything marked **blocked** must not be started; see `DEPENDENCY_MAP.md` and §9.

### 1.3 Global Definition of Done (applies to every task)

A task is Done only when all of the following are true:

1. Code is merged behind review; TypeScript `strict`; no `any` added to pass CI.
2. Acceptance criteria in this document are demonstrably met (test or recorded manual evidence).
3. Unit tests added/updated; integration tests where the task touches the DB, state machine or money.
4. Request/response shapes live in the server `contracts/` source; OpenAPI regenerated with no unexplained diff, and the client pins the new artefact when it consumes the change.
5. Errors use the shared `AppError` code from `SRS.md` §8; no stack traces or gateway/Mongo internals leak.
6. Mutations emit the audit event listed in `BUSINESS_LOGIC.md` §13.
7. Logs are structured and free of PII, tokens, card data and secrets.
8. Docs updated in the same PR if behaviour, data shape or a decision changed.
9. `npm run lint && npm run typecheck && npm run test && npm run build` is green in **every affected repository**; a cross-repo change requires both pipelines.
10. No secret, credential or real PII in the diff; `.env.example` updated for every new variable.

Epic-level Definition of Done adds the outcome listed under each epic.

---

## 2. Epic index

| Epic | Title | Roadmap phase | Milestone | Tasks | Effort |
| --- | --- | --- | --- | --- | --- |
| EP-01 | Engineering Foundations & Platform | 0 | M0 | 9 | 6.0 pd |
| EP-02 | Identity, Authentication & Authorization | 1 | M0/M1 | 9 | 5.0 pd |
| EP-03 | Catalogue & Fare Management | 2 | M1 | 5 | 5.0 pd |
| EP-04 | Search & Trip Discovery | 2 | M1 | 3 | 3.0 pd |
| EP-05 | Seat Map & Booking Reservation | 3 | M2 | 7 | 6.0 pd |
| EP-06 | Checkout & Payments | 4 | M3 | 8 | 8.0 pd |
| EP-07 | Ticketing & Verification | 5 | M4 | 4 | 3.5 pd |
| EP-08 | Cancellation, Refunds & Trip Cancellation | 5 | M4 | 5 | 2.5 pd |
| EP-09 | Transactional Notifications | 5 | M4 | 3 | 1.0 pd |
| EP-10 | Security, Observability & Accessibility Hardening | 6 | M5 | 9 | 5.0 pd |
| EP-11 | Deployment, Operations & Launch | 7 | M6 | 6 | 4.0 pd |
| **Total** | | | | **68** | **49.0 pd** |

> The epic-to-phase mapping mirrors the roadmap. EP-03 + EP-04 together are Phase 2; EP-07 + EP-08 + EP-09 together are Phase 5. No phase is split across sprints in a way that delays its milestone.

---

## 3. EP-01 — Engineering Foundations & Platform

**Roadmap phase:** 0 · **Milestone:** M0 (shell deployed) · **Effort:** 6.0 pd
**Workstreams:** Platform, DB, TEST, OPS, DOCS

### 3.1 Description and business value

Create two independent repositories, the versioned contract artefact, the server auth foundation, API/client skeletons, local infrastructure and CI so that every later task starts from a building, tested, deployable base. This epic exists because the architecture depends on a **single source of truth** for contracts (`ADR-014`, `ADR-023`) and **one** Better Auth instance in the API (`ADR-024`); getting either wrong is expensive to fix later.

### 3.2 Requirements served

`NFR-12` (maintainability), `SYSTEM_DESIGN.md` §2–§4, §10, `SECURITY.md` §3 (config), `IMPLEMENTATION_ROADMAP.md` Phase 0.
Related decisions: `ADR-014`, `ADR-023`, `ADR-024`; closed `OD-1`; open decisions `D5`, `OD-2`, `OD-3`, `OD-5`, `OD-7`.

### 3.3 User stories

- **US-0101** — As an engineer, I want one command to start both apps against a local Mongo replica set, so that I can develop and test without cloud dependencies.
- **US-0102** — As a reviewer, I want CI to block merges on lint/typecheck/test/build, so that `main` stays deployable.
- **US-0103** — As the lead, I want blocking decisions closed before code, so that auth, domain and email are not reworked mid-project.

### 3.4 Tasks

| ID | Task | Workstream | Priority | Effort | Depends on |
| --- | --- | --- | --- | --- | --- |
| T-0101 | Close blocking decisions and approve the plan | DOCS | High | 0.5 pd | — |
| T-0102 | Scaffold client and server repositories | Platform | High | 1.25 pd | — |
| T-0103 | Contracts foundation and publish pipeline | BE | High | 0.5 pd | T-0102 |
| T-0104 | Server Better Auth foundation | AUTH | High | 0.5 pd | T-0102 |
| T-0105 | API skeleton (app factory, env, Mongo, health, errors, logging) | BE | High | 1.0 pd | T-0102, T-0103 |
| T-0106 | Client skeleton (App Router, UI base, API/auth clients) | FE | High | 0.5 pd | T-0102, T-0103 |
| T-0107 | Local infrastructure (Mongo replica set, env example) | OPS | High | 0.5 pd | T-0102 |
| T-0108 | CI pipeline and branch protection | OPS | High | 1.0 pd | T-0102, T-0105, T-0106 |
| T-0109 | Dev and preview environments | OPS | High | 0.25 pd | T-0101, T-0105, T-0106, T-0107, T-0108 |

#### T-0101 — Close blocking decisions and approve the plan

- **Description:** Obtain sign-off on the planning docs and record decisions `D5` (parent domain + cookie prefix), `D1` (Resend sender domain), `D2`/`D4` (admin/staff MFA vs IP allowlist) plus `OD-2`, `OD-3`, `OD-5` and `OD-7` in `DECISIONS.md`. `OD-1` is already closed. This is a documentation task; it does not implement anything.
- **Acceptance criteria:**
  - Each doc listed in `AGENTS.md` §2 has a named approver and status `approved`, or an explicit deferral with owner and phase.
  - `D5`, `D1`, `D2`, `D4`, `OD-2`, `OD-3`, `OD-5`, `OD-7` each have a recorded decision and the environment/tooling names they affect.
  - No task in Sprints 1–2 depends on an undecided item.
  - No business rule or architecture is changed by this task.
- **Evidence:** Decision entries merged; links recorded in the sprint plan.

#### T-0102 — Scaffold client and server repositories

- **Description:** Create `railway-express-tickets-client` (Next.js 16 App Router) and `railway-express-tickets-server` (Express 5) as independent Git repositories, each with its own `package.json`, lockfile, strict TypeScript config and lint rules. No npm workspaces and no shared lockfile.
- **Acceptance criteria:**
  - Each repository has exactly one `package.json` and one lockfile; neither declares workspaces or imports the other by path.
  - Both applications start in dev independently; the client runs on `localhost:3000`, the server on `localhost:4000`.
  - `tsconfig.json` enables `strict`, ESM and Node 22; strict lint rules are present in both.
  - ESLint `no-restricted-imports` prevents server code from importing client code and vice versa; `no-restricted-imports` inside the server enforces the module boundaries in `SYSTEM_DESIGN.md` §2.
  - Scripts exist in each repo: `dev`, `build`, `lint`, `typecheck`, `test`.
- **Evidence:** Both `npm run dev` commands start; both `npm run build` commands succeed; no cross-repo import.

#### T-0103 — Contracts foundation and publish pipeline

- **Description:** Build the server-owned contract source (`contracts/`): error codes, money helpers, pagination and the first Zod schemas; publish it as the versioned private package `@railway-express/contracts` (`OD-1`, closed).
- **Acceptance criteria:**
  - Error-code enum matches `SRS.md` §8 and `API_SPECIFICATION.md` §1.3 exactly (parity unit test in both directions).
  - Money helpers convert integer poisha to the gateway string `(poisha/100).toFixed(2)` and format BDT for display; floats and negative values are rejected by tests.
  - `station` and `trip` schemas exist, strip unknown keys, and export inferred types.
  - Cursor pagination helper exists with opaque, signed cursors; `limit` 1–50 default 20; invalid cursor → `VALIDATION_ERROR`.
  - CI publishes the contract artefact and generated `openapi.json` from the same commit; a version is immutable and consumable by the client.
  - No server-only code, Mongoose types or secrets are included in the published artefact.
- **Evidence:** Package/artefact downloadable; OpenAPI diff job green; consumer smoke test in the client.

#### T-0104 — Server Better Auth foundation

- **Description:** Create the single Better Auth instance in the server with the native MongoDB adapter, the env schema and the plugin set. Mounting happens in `T-0201`.
- **Acceptance criteria:**
  - One `auth.ts` exports the instance; it uses a native `MongoClient`, never Mongoose.
  - Env is validated with Zod (secret, base URL, cookie domain, trusted origins); missing values fail boot without printing secrets.
  - Plugins are `admin()` and optional `twoFactor()`; `nextCookies()` is absent.
  - The client repository contains no auth server instance and no `BETTER_AUTH_SECRET`.
  - A unit test boots the instance against a local replica set and asserts: secret length, cookie domain from `D5`, trusted origins, `defaultRole`, and plugin order.
  - No secret is logged or serialized in errors.
- **Evidence:** Factory unit test; env failure test; secret scan green.

#### T-0105 — API skeleton

- **Description:** Build the Express app factory and platform middleware so domain modules can plug in without touching HTTP plumbing.
- **Acceptance criteria:**
  - `createApp(deps)` is testable without listening; `index.ts` handles listen and graceful shutdown.
  - Env is validated at boot; the process exits non-zero on missing/invalid values and never prints secrets.
  - One Mongoose connection, with index sync disabled outside development; connection errors surface on `/health/ready`.
  - `GET /health/live`, `/health/ready`, `/version` behave per `API_SPECIFICATION.md` §6.
  - Middleware order matches `SYSTEM_DESIGN.md` §4.3: requestId → pino → helmet → CORS → Better Auth handler (raw body) → body limits → auth slot → CSRF slot → idempotency slot → validation slot → controller → error handler.
  - The Better Auth handler is mounted before the JSON parser; an integration test proves a request body is not consumed before auth.
  - Typed `AppError` maps to the standard error envelope; unknown errors return `INTERNAL_ERROR` with `requestId` and no stack trace.
  - Integration tests cover 404 envelope, mapped AppError, and oversized body.
- **Evidence:** Health checks green; error-envelope tests green.

#### T-0106 — Client skeleton

- **Description:** Build the Next 16 shell, UI primitives, typed API client and Better Auth React client that every page will reuse.
- **Acceptance criteria:**
  - App Router layout, Tailwind and shadcn base components; no MongoDB driver, no database URI and no auth secret.
  - `lib/api/client.ts` uses `credentials: include`; `lib/api/server.ts` forwards the incoming cookie and sets `x-request-id`.
  - `lib/auth-client.ts` creates the Better Auth client against `NEXT_PUBLIC_API_URL`; there is no `app/api/auth` route.
  - Env is validated at boot; a missing API URL fails the build/dev start with a clear message.
  - Landing/search placeholder renders at 360 px without horizontal scroll.
  - All user-facing strings live in one module; BDT and `Asia/Dhaka` formatting helpers are centralized (NFR-10).
  - `npm run build` passes.
- **Evidence:** Preview page; build log; bundle contains no secret.

#### T-0107 — Local infrastructure

- **Description:** One-command local stack for development and integration tests, owned by the server repository.
- **Acceptance criteria:**
  - Docker Compose starts MongoDB 7 as a single-node replica set with a healthcheck and init script.
  - `.env.example` lists every server variable in `SYSTEM_DESIGN.md` §10 with safe placeholders; the client `.env.example` contains only public values.
  - `npm run dev` works against local Mongo; test database naming is `railway_express_test_<workerId>`.
  - A short runbook explains reset, seed and teardown commands, including starting the API before the client.
- **Evidence:** Fresh-clone setup tested by a second engineer.

#### T-0108 — CI pipeline and branch protection

- **Description:** Continuous integration in both repositories that enforces the verification loop from `AGENTS.md` §6.
- **Acceptance criteria:**
  - Each repository's PR pipeline runs lint, typecheck, unit and build; failures block merge.
  - The server integration job starts a Mongo replica set service and runs tests with an isolated DB per worker.
  - The server release job publishes the contract artefact and OpenAPI from the same tag (`OD-1`).
  - gitleaks secret scan and `npm audit --audit-level=high` run in both repositories.
  - Branch protection on each `main` requires the pipeline and one review.
  - Verify jobs target under 10 minutes; caching configured for dependencies.
- **Evidence:** Green pipelines on sample PRs in both repos; protection settings links.

#### T-0109 — Dev and preview environments

- **Description:** Cloud environments for demos, preview reviews and integration runs. Previews live on unrelated hosts, so preview auth uses the documented `bearer()` fallback; the production cookie flow is proven separately at go-live (`T-1101`).
- **Acceptance criteria:**
  - Atlas dev cluster (replica set) with a least-privilege app user, separate from the test database.
  - Client preview on Vercel, API preview on its own container host; no shared parent domain is assumed (`OD-5`).
  - Preview auth mode is opt-in (`PREVIEW_AUTH_MODE=bearer`) and enables the `bearer()` plugin only in that mode; a boot assertion refuses bearer mode when `NODE_ENV=production` and the app is not a preview.
  - Production env files keep cookies only: `crossSubDomainCookies`, `AUTH_COOKIE_DOMAIN`, `trustedOrigins`, and no bearer plugin.
  - Env vars documented per repository; no secrets in either repo or in the client bundle.
  - `/health/ready` green on the API; the client can load the API landing data; preview URLs recorded in the planning repo.
  - Teardown/rollback steps documented.
- **Evidence:** Preview URLs; health responses; a preview sign-in demonstrating bearer mode, plus a config test proving production rejects it.

### 3.5 Epic Definition of Done

- `lint`, `typecheck`, `test`, `build` pass locally and in CI in **both** repositories.
- Both apps deploy to preview URLs; the API health checks are green; preview auth works in the documented bearer mode.
- The contract artefact is published and pinned by the client; there is no shared auth config package.
- No business logic exists yet — this is deliberate (Phase 0 exit).

---

## 4. EP-02 — Identity, Authentication & Authorization

**Roadmap phase:** 1 · **Milestone:** M0/M1 · **Effort:** 5.0 pd
**Workstreams:** AUTH, SEC, BE, FE, TEST

### 4.1 Description and business value

Sign-up, sign-in, sign-out and server-side roles, with **one** session issuer in the API and no second auth instance. This epic delivers the trust boundary for every booking and admin action. It implements `ADR-024` and `ADR-019` and closes the "cookie works on the web but not the API" risk early.

### 4.2 Requirements served

`FR-10` (only authenticated passengers book), `NFR-06`, `SECURITY.md` §3–§6, `SRS.md` §3, `UC-04` precondition.
Related decisions: `ADR-024`, `ADR-017`, `ADR-019`; open decisions `D1`, `D2`, `D4`, `D5`, `OD-2`, `OD-4`.

### 4.3 User stories

- **US-0201** — As a passenger, I want to sign up and sign in, so that I can book and see my bookings.
- **US-0202** — As an admin, I want to provision staff accounts and change roles server-side, so that gate staff can verify tickets without gaining refund rights.
- **US-0203** — As a security reviewer, I want the same session to work on the web and API without a bypass header, so that there is exactly one authorization surface.

### 4.4 Tasks

| ID | Task | Workstream | Priority | Effort | Depends on |
| --- | --- | --- | --- | --- | --- |
| T-0201 | Mount Better Auth in Express | AUTH | High | 1.0 pd | T-0104, T-0105 |
| T-0202 | Roles, access control and protected fields | AUTH | High | 0.5 pd | T-0201 |
| T-0203 | API-issued cookies, trusted origins, CORS | AUTH | High | 0.5 pd | T-0101, T-0105, T-0201 |
| T-0204 | API auth middleware, role guard, CSRF and rate limits | SEC | High | 1.25 pd | T-0105, T-0201, T-0203 |
| T-0205 | Cookie contract and cross-origin session tests | TEST | High | 0.25 pd | T-0106, T-0108, T-0201, T-0203 |
| T-0206 | Auth pages, `/me`, session helpers | FE | High | 0.5 pd | T-0106, T-0201, T-0202 |
| T-0207 | Staff/admin provisioning and role audit | AUTH | High | 0.5 pd | T-0202, T-0204 |
| T-0208 | Email verification and password reset | AUTH | Medium | 0.25 pd | T-0101, T-0201 |
| T-0209 | IDOR/role matrix harness | TEST | High | 0.25 pd | T-0108, T-0204 |

#### T-0201 — Mount Better Auth in Express

- **Description:** Mount the single auth instance at `/api/auth/*` with `toNodeHandler` and make sessions work end-to-end in development.
- **Acceptance criteria:**
  - The handler is created with `toNodeHandler(auth)` and mounted **before** `express.json()`, after CORS.
  - Sign-up, sign-in and sign-out work against Mongo; a `session` document is created and revoked correctly.
  - `admin()` plugin routes (including `/api/auth/admin/*`) respond through the API host.
  - `nextCookies()` is absent; no auth options exist in the client.
  - No auth secret or password hash is exposed in responses or logs.
- **Evidence:** Integration test for sign-in/out; session collection inspection; body-parser ordering test.

#### T-0202 — Roles, access control and protected fields

- **Description:** Define the three roles and ensure roles cannot be set by clients.
- **Acceptance criteria:**
  - Admin plugin access control defines `passenger`, `counter_staff`, `admin`; `defaultRole` is `passenger`.
  - A sign-up payload containing `role: "admin"` is stripped or rejected; a test proves the stored role is `passenger`.
  - `phoneNumber` is an optional additional field; no other custom field accepts role-like input.
  - Role values match `SECURITY.md` §4 and `SRS.md` §3.
- **Evidence:** Schema test; role-injection test.

#### T-0203 — API-issued cookies, trusted origins, CORS

- **Description:** Configure the parent-domain cookie issued by the API and the allowlists required for direct browser→API calls.
- **Acceptance criteria:**
  - `crossSubDomainCookies` uses the `D5` parent domain in production and is disabled for host-only `localhost` in dev.
  - Cookie flags are HttpOnly, Secure (production), SameSite=Lax, Path=/; the `__Secure-` prefix is enabled with secure cookies.
  - `trustedOrigins` contains only the client origin (plus localhost in dev); no wildcard in production.
  - CORS allows only the client origin with credentials, methods, allowed headers `Content-Type, Idempotency-Key, X-Request-Id`, and exposed `X-Request-Id, X-RateLimit-*, Retry-After`; it covers `/api/auth/*`.
  - Config tests assert an unknown origin is rejected and no origin is reflected.
- **Evidence:** Config tests; browser devtools cookie check on the localhost pair; the production parent-domain check is `T-1101`.

#### T-0204 — API auth middleware, role guard, CSRF and rate limits

- **Description:** The single authorization and abuse-control layer for every API route.
- **Acceptance criteria:**
  - Auth middleware parses the session once per request via `auth.api.getSession({ headers })` and attaches `{ userId, role, sessionId }`; headers are never trusted for identity.
  - `requireRole(...)` composes on top; unauthenticated → `401 UNAUTHENTICATED`, wrong role → `403 FORBIDDEN`, foreign resource → `404` (enforced by services).
  - State-changing routes reject a missing/untrusted `Origin` and `Sec-Fetch-Site: cross-site`; Better Auth's own endpoints are not re-implemented.
  - Rate limiter implements `API_SPECIFICATION.md` §1.4 (public reads, booking creation, payment initiation, verification, admin mutations), returns `429` with `Retry-After` and `X-RateLimit-*`, and is shared across API instances. Gateway callbacks are exempt from IP limits.
  - Tests cover 401, 403, origin rejection and a 429 response.
- **Evidence:** Middleware tests; rate-limit test.

#### T-0205 — Cookie contract and cross-origin session tests

- **Description:** Prove the API-issued cookie is accepted by the API from the client origin, and catch configuration drift across the two repositories.
- **Acceptance criteria:**
  - Server test signs in against the API and asserts the `Set-Cookie` attributes (Domain, HttpOnly, Secure, SameSite, prefix) and that the same cookie returns the same `userId` and `role`.
  - Client Playwright test signs in from the web origin against a **localhost staging pair** (`localhost:3000` ↔ `localhost:4000`), where the host-only dev cookie is exercised end to end; the preview bearer fallback is tested separately and is not counted as proof of the cookie flow.
  - The test fails when the cookie domain, trusted origins or client `NEXT_PUBLIC_API_URL` is deliberately wrong.
  - Runs in both PR pipelines (server contract job; client E2E job), not only nightly.
  - The production parent-domain cookie is **not** covered here; it is a go-live gate in `T-1101`.
- **Evidence:** CI job links; one deliberate-drift failure demonstrated.

#### T-0206 — Auth pages, `/me`, session helpers

- **Description:** User-facing authentication and the server-side helpers used by every protected page.
- **Acceptance criteria:**
  - Sign-up, sign-in, sign-out, forgot-password and reset-password pages validate fields and return generic errors (no account enumeration).
  - `redirectTo` is accepted only for same-origin paths, validated in one helper.
  - `requireSession` and `requireRole` call the API (`/api/v1/me`) with the forwarded cookie and fail closed on error/timeout; no local session verification.
  - `proxy.ts` does optimistic cookie-presence redirects only and is commented as non-authorization.
  - `GET /me` returns `id`, `name`, `email`, `role`, `emailVerified` per `API_SPECIFICATION.md` §3.1.
  - Keyboard-only and 360 px checks pass.
- **Evidence:** Playwright auth flow; page-level role tests; API-down fail-closed test.

#### T-0207 — Staff/admin provisioning and role audit

- **Description:** Server-side account provisioning and auditable role changes.
- **Acceptance criteria:**
  - An admin can create a staff account via the admin plugin or seed script; there is no public staff/admin sign-up route.
  - Role changes are server-side, cannot target self, and emit `auth.role.change` with actor and before/after.
  - Banning a user revokes sessions; the next request returns `401`.
  - Tests cover staff creation, role change, self-change rejection and ban revocation.
- **Evidence:** Integration tests; audit row.

#### T-0208 — Email verification and password reset

- **Description:** Wire verification and reset flows through Better Auth callbacks using **Resend** (`D1` sender domain).
- **Acceptance criteria:**
  - Verification and reset tokens are single-use; a successful reset invalidates existing sessions.
  - Sender domain and Resend API key come from server env; dev/staging use the Resend sandbox or a stub.
  - Redirect/callback URLs are restricted to trusted client origins; no open redirect.
  - Responses are generic; Better Auth rate limits are active.
  - An E2E test with a stubbed provider covers sign-up → verify → reset.
- **Evidence:** E2E test; email rendered in a test inbox.

#### T-0209 — IDOR/role matrix harness

- **Description:** An executable authorization matrix so a missing check fails CI.
- **Acceptance criteria:**
  - Harness enumerates every protected route and asserts: unauthenticated 401, wrong role 403, foreign resource 404, owner 200.
  - Each route declares required auth metadata; a parity test compares it to `SECURITY.md` §4.
  - A new route without matrix registration fails the test.
- **Evidence:** Matrix report in CI.

### 4.5 Epic Definition of Done

- A passenger can register, sign in and sign out; an admin can create a staff user; a banned user is rejected immediately.
- The cookie contract test is green in CI.
- Every protected route declares and enforces a role; the IDOR matrix scaffold runs in CI.
- `D5`, `D1`, `D2`, `D4` are closed or explicitly deferred with a compensating control.

---

## 5. EP-03 — Catalogue & Fare Management

**Roadmap phase:** 2 (part 1) · **Milestone:** M1 · **Effort:** 5.0 pd
**Workstreams:** DB, BE, FE, SEC

### 5.1 Description and business value

Everything an operator sells starts here: stations, routes with ordered stops, coach classes, trains, coaches and seats, schedules and fares, with audit and soft-disable. Correct catalogue data is a precondition for search, trip generation and fare computation. This epic also creates the `bookingseats` model and its **partial unique index** early, because the search availability read path depends on it (this is a deliberate sequencing decision; see §9, G-03).

### 5.2 Requirements served

`FR-40`, `FR-42`, `FR-44`, `UC-09`, `SRS.md` §6.1 (fare inputs), `DATABASE_DESIGN.md` §3.1–3.8, §4.
Related decisions: `ADR-004`, `ADR-021`; open decision `D6` (horizon affects generation, used in EP-04).

### 5.3 User stories

- **US-0301** — As an admin, I want to manage stations, routes, trains, coaches and fares, so that the catalogue matches the real timetable.
- **US-0302** — As an admin, I want invalid routes and missing fares rejected, so that I cannot publish an unbookable trip.
- **US-0303** — As an operator, I want deletes to be soft and audited, so that historical bookings stay intact.

### 5.4 Tasks

| ID | Task | Workstream | Priority | Effort | Depends on |
| --- | --- | --- | --- | --- | --- |
| T-0301 | Catalogue models, indexes and migrations (incl. `bookingseats` index) | DB | High | 1.5 pd | T-0105, T-0107 |
| T-0302 | Admin station and route CRUD (with stops) | BE | High | 1.0 pd | T-0204, T-0301 |
| T-0303 | Coach class, train, coach and seat admin | BE | High | 1.0 pd | T-0204, T-0301 |
| T-0304 | Fare management and publish guard | BE | High | 0.5 pd | T-0302, T-0303 |
| T-0305 | Admin catalogue UI | FE | High | 1.0 pd | T-0206, T-0302, T-0303, T-0304 |

#### T-0301 — Catalogue models, indexes and migrations

- **Description:** Implement the catalogue data layer exactly as designed, plus the seat-reservation index that the availability read path needs.
- **Acceptance criteria:**
  - Mongoose schemas and indexes for `stations`, `routes` (embedded stops), `coachclasses`, `trains`, `coaches`, `seats`, `schedules`, `fares` match `DATABASE_DESIGN.md` §3.1–3.8.
  - `bookingseats` schema and the **partial unique index `{tripId, seatId}` where `active:true`** are created by migration. No application-level uniqueness check substitutes for it.
  - Migration scripts are idempotent, forward-only, logged, and use `createIndexes`/`collMod`; `autoIndex` is disabled in production.
  - Validation: route `seq` starts at 1 and is contiguous, distance strictly increases, at least 2 stops; seat label unique per coach; fare integer ≥ 1000 poisha.
  - Integration tests assert duplicate-key behaviour and validation failures.
- **Evidence:** Migration run on a restored snapshot; index listing (`getIndexes`) recorded.

#### T-0302 — Admin station and route CRUD

- **Description:** Admin endpoints for stations and routes, including replacing ordered stops.
- **Acceptance criteria:**
  - `GET/POST/PATCH/DELETE /admin/stations` and `/admin/routes` plus `PUT /admin/routes/:id/stops` behave per `API_SPECIFICATION.md` §4.9.
  - Zod validates every body/param; DTO mappers only; controllers never touch Mongoose.
  - Deleting a referenced entity is forbidden (`409`) and becomes a soft-disable (`active:false`). Replacing stops is rejected with `409` when future trips exist.
  - Every mutation writes an audit row with actor, before/after and `requestId`.
  - Integration tests cover 409, audit and role enforcement.
- **Evidence:** API tests; audit rows.

#### T-0303 — Coach class, train, coach and seat admin

- **Description:** Manage the physical consist and generate seats idempotently.
- **Acceptance criteria:**
  - CRUD for coach classes, trains and coaches; coach creation generates seats with `bulkWrite` upsert by `{coachId,label}`.
  - `seatCount` equals generated seats; running generation twice changes nothing and creates no duplicates.
  - Soft-disable is blocked while future confirmed bookings exist (`409`).
  - Tests cover idempotent seat generation, duplicate label rejection and referenced-delete 409.
- **Evidence:** Integration tests; seat count assertion.

#### T-0304 — Fare management and publish guard

- **Description:** Fare rows per route segment and class, with the rule that a missing fare blocks publication.
- **Acceptance criteria:**
  - CRUD for `fares` with unique `{routeId, fromSeq, toSeq, classCode}`; `amountPoisha` is an integer ≥ 1000 (gateway minimum).
  - Trip generation/publish is blocked when any required segment/class fare is missing, and the error names the missing rows (`FR-42`).
  - Editing a fare never changes an existing booking's fare snapshot (test).
  - Every fare mutation is audited.
- **Evidence:** Guard test; snapshot immutability test.

#### T-0305 — Admin catalogue UI

- **Description:** The admin screens that make the catalogue usable without direct DB edits.
- **Acceptance criteria:**
  - Tables and forms for stations, routes/stops, coach classes, trains, coaches, schedules and fares, with field-level validation.
  - `409` and validation errors are shown inline without losing form state; destructive actions require confirmation.
  - Empty/loading/error states exist; pages are keyboard navigable and usable at 360 px.
  - Playwright: create station → route → coach → fare → schedule, and see each persisted after reload.
- **Evidence:** Playwright flow 7 (partial); screenshots at 360 px.

### 5.5 Epic Definition of Done

- Seeded catalogue renders consistent data; generation-related fare validation blocks incomplete routes.
- Deleting a referenced station/coach returns `409`; entities are soft-disabled instead.
- The `bookingseats` partial unique index exists in every environment, verified by a migration check.
- Every catalogue mutation is audited and role-gated.

---

## 6. EP-04 — Search & Trip Discovery

**Roadmap phase:** 2 (part 2) · **Milestone:** M1 · **Effort:** 3.0 pd
**Workstreams:** BE, FE, DB

### 6.1 Description and business value

Turn the catalogue into dated, searchable inventory. An admin generates trips for a schedule and date range; guests find them by origin, destination and date and see fares and availability without signing in. This is the top of the booking funnel (`PRD.md` §11).

### 6.2 Requirements served

`FR-01`, `FR-02`, `FR-03`, `FR-04` (data part), `FR-41`, `UC-01`, `UC-10`, `SRS.md` §6.1, `AC-45` (where defined).
Related decisions: `ADR-004`, `ADR-015`; open decision `D6`.

### 6.3 User stories

- **US-0401** — As a guest, I want to search a route and date, so that I can see trips, fares and availability.
- **US-0402** — As a passenger, I want to open a trip and see its stops and class fares, so that I can choose before signing in.
- **US-0403** — As an admin, I want trips generated for a date range without duplicates, so that inventory is ready ahead of travel.

### 6.4 Tasks

| ID | Task | Workstream | Priority | Effort | Depends on |
| --- | --- | --- | --- | --- | --- |
| T-0401 | Schedules and idempotent trip generation (endpoint + job) | BE | High | 1.0 pd | T-0204, T-0301, T-0302, T-0303 |
| T-0402 | Public stations and trip search endpoints | BE | High | 1.0 pd | T-0301, T-0304, T-0401 |
| T-0403 | Search and trip detail UI | FE | High | 1.0 pd | T-0106, T-0402 |

#### T-0401 — Schedules and idempotent trip generation

- **Description:** Schedule CRUD, dated trip materialization and read-only admin trip views.
- **Acceptance criteria:**
  - Schedule CRUD stores route, train, `HH:mm` departure, operating days and validity window; uniqueness `{routeId, trainId, departureTime}` enforced.
  - `POST /admin/trips/generate` and the daily job create one trip per `(scheduleId, serviceDate)`: skip non-operating weekdays, past dates and existing trips; reject ranges over 60 days.
  - `departureAt` is computed from the Dhaka date + schedule time + route offsets and stored as UTC; no `new Date('YYYY-MM-DD')` anywhere (unit test with a timezone boundary).
  - Running generation twice creates zero duplicates (`AC-45`); the job uses the Mongo lease and reports `created`/`skipped`/`lastRunAt`.
  - `GET /admin/trips` and `GET /admin/trips/:id` are read-only and filterable; no manual trip creation in v1.
- **Evidence:** Integration test; job run record.

#### T-0402 — Public stations and trip search endpoints

- **Description:** Public read endpoints that power discovery, including availability and caching.
- **Acceptance criteria:**
  - `GET /stations`, `GET /trips?from&to&date`, `GET /trips/:id` match `API_SPECIFICATION.md` §2.1–2.3; `from ≠ to`, date within today..today+30 (`Asia/Dhaka`), departure ≥ now + 30 min, results capped at 50 and sorted by departure.
  - No matching trips returns `200` with an empty array, never `404`.
  - `seatsAvailable` per class is derived from active `bookingseats` rows (total seats minus active reservations); no counters and no cached counters. `RESERVED`/`BOOKED` are resolved in the seat map, not here.
  - Cache headers: stations 1 h, search `s-maxage=30, stale-while-revalidate=60`, trip detail per `SYSTEM_DESIGN.md` §6; no PII in any public payload.
  - Contract tests parse every documented example in the API spec; query validation returns `400 VALIDATION_ERROR`.
- **Evidence:** API tests; `Cache-Control` assertions; seeded search output.

#### T-0403 — Search and trip detail UI

- **Description:** Guest-facing search and trip detail pages (server-rendered shell, client interactions).
- **Acceptance criteria:**
  - Search form has origin/destination/date with accessible validation, station suggestions from `/stations`, and a clear swap action.
  - Results show departure/arrival, duration, per-class fare and seats remaining; trip detail shows the stop sequence and class selection.
  - Empty, loading and error states are explicit; the empty state suggests changing date/route rather than showing a generic error.
  - RSC fetch uses `cache: 'no-store'`; no authenticated or booking data is cached; links preserve search context.
  - Keyboard-only and 360 px pass; Playwright flow 1 succeeds for a seeded date.
- **Evidence:** E2E flow 1; axe run.

### 6.5 Epic Definition of Done

- A guest can search a seeded route/date and open a trip without signing in.
- Running generation twice for the same schedule/date creates no duplicates (`AC-45`).
- Availability in search is derived from the database, not a counter or cache.
- Public responses carry the documented cache headers and contain no PII.

---

## 7. EP-05 — Seat Map & Booking Reservation

**Roadmap phase:** 3 · **Milestone:** M2 (race-free reservation) · **Effort:** 6.0 pd
**Workstreams:** BE, FE, DB, TEST

### 7.1 Description and business value

The core of the product: a live seat map and an atomic booking that **cannot double-sell a seat**. This epic implements the single most important invariant in the system (`NFR-01`, `SRS.md` §6.2) using the partial unique index and a transaction — never a UI check or a counter. It also starts the 10-minute payment window.

### 7.2 Requirements served

`FR-11`–`FR-19`, `FR-04` (seat status display), `UC-02`–`UC-04`, `NFR-01`, `AC-10`, `AC-14`, `TESTING.md` I-01..I-12.
Related decisions: `ADR-004`, `ADR-005`, `ADR-006`, `ADR-020`; business rules `BR-01`, `BR-02`, `BR-03`, `BR-09`.

### 7.3 User stories

- **US-0501** — As a passenger, I want to see which seats are free, reserved or booked, so that I pick a seat that is actually available.
- **US-0502** — As a passenger, I want 1–6 seats reserved atomically when I submit, so that I never pay for a seat someone else holds.
- **US-0503** — As an engineer, I want the no-double-booking guarantee enforced by the database, so that a race cannot sell a seat twice even under load.

### 7.4 Tasks

| ID | Task | Workstream | Priority | Effort | Depends on |
| --- | --- | --- | --- | --- | --- |
| T-0501 | Seat map endpoint (derived availability) | BE | High | 0.75 pd | T-0301, T-0303, T-0401 |
| T-0502 | Accessible seat map UI with polling | FE | High | 1.5 pd | T-0106, T-0403, T-0501 |
| T-0503 | Booking model, seat repository and PNR generator | DB | High | 0.75 pd | T-0301, T-0401 |
| T-0504 | Transactional `POST /bookings` with limits and idempotency | BE | High | 1.5 pd | T-0204, T-0304, T-0501, T-0503 |
| T-0505 | Checkout auth gate and selection preservation | FE | High | 0.5 pd | T-0206, T-0502, T-0504 |
| T-0506 | Payment-window countdown and expiry UX | FE | Medium | 0.5 pd | T-0504 |
| T-0507 | Concurrency proof (I-01..I-08, k6 seat rush) | TEST | High | 0.5 pd | T-0108, T-0301, T-0504 |

#### T-0501 — Seat map endpoint

- **Description:** Return every seat in a class with its derived status and, for reservations, the payment-window end.
- **Acceptance criteria:**
  - `GET /trips/:tripId/seat-map?classCode=` matches `API_SPECIFICATION.md` §2.4 and is guest-readable.
  - Status is derived: `RESERVED` = active seat on a `PENDING_PAYMENT` booking (with `paymentExpiresAt`), `BOOKED` = active seat on `CONFIRMED`, otherwise `AVAILABLE`.
  - No counter or cached availability is used; unknown trip/class → `404`; invalid class → `400`.
  - Response for the reference train is ≤ 200 KB; header is `Cache-Control: no-cache`.
  - Integration test: pending → RESERVED, confirmed → BOOKED, released → AVAILABLE.
- **Evidence:** API test + payload size measurement.

#### T-0502 — Accessible seat map UI with polling

- **Description:** The interactive seat grid used by guests and passengers.
- **Acceptance criteria:**
  - Coaches and classes are selectable; legend distinguishes available/reserved/booked with colour **and** text.
  - Polling every 15 s uses `AbortController` and pauses when the tab is hidden; manual refresh exists.
  - Keyboard: seats are focusable, arrow-key navigation works, `aria-label` includes label and status, sold-seat changes are announced.
  - Selection is capped at 6 and shows a provisional total; the selection is held in client state only.
  - axe reports no serious/critical issues; usable at 360 px.
- **Evidence:** E2E + axe + manual keyboard pass.

#### T-0503 — Booking model, seat repository and PNR generator

- **Description:** The booking aggregate, the only write path for seat rows, and the PNR.
- **Acceptance criteria:**
  - `Booking` and `BookingSeat` schemas, indexes and `schemaVersion` match `DATABASE_DESIGN.md` §3.10–3.11; passengers are embedded with fare/seat snapshots.
  - Repository is the only layer touching the models; service and controller layers stay clean.
  - PNR is 10 characters from `23456789ABCDEFGHJKLMNPQRSTUVWXYZ`, generated with a CSPRNG, unique-indexed, retried at most 3 times then fails with a reference.
  - Unit tests cover PNR length/alphabet, collision retry, and snapshot immutability.
- **Evidence:** Unit tests + index assertions.

#### T-0504 — Transactional `POST /bookings` with limits and idempotency

- **Description:** The atomic reservation endpoint described by `UC-04` and `SYSTEM_DESIGN.md` §5.1.
- **Acceptance criteria:**
  - Requires an authenticated passenger and an `Idempotency-Key`; validates 1–6 distinct seats, one class, trip bookable ≥ 30 min before departure.
  - One transaction inserts the booking and `BookingSeat(active:true)` rows; a duplicate key aborts everything and returns `409 SEAT_UNAVAILABLE` with the offending `seatIds`.
  - Server recomputes fares; `expectedTotalPoisha` mismatch → `409 STATE_CONFLICT`; per-user limits (2 unpaid bookings, 10 active seats) → `409 STATE_CONFLICT` with the documented reason (`BR-09`).
  - `TransientTransactionError` is retried once; a second failure surfaces as `409`/`500` per policy, never a partial booking.
  - Returns PNR, seats, total and `expiresAt = now + 10 min`; duplicate key replay returns the cached response (`Idempotent-Replayed: true`).
  - Audit `booking.create` is written with the transaction.
- **Evidence:** Integration tests I-01..I-06, I-10..I-12; idempotency replay test.

#### T-0505 — Checkout auth gate and selection preservation

- **Description:** Let a guest select seats, then sign in without losing the selection.
- **Acceptance criteria:**
  - Selecting seats as a guest shows a sign-in prompt; after authentication the user returns to the same trip with the selection intact.
  - A seat taken in the meantime is marked unavailable before submission; no server state is created for guests.
  - `redirectTo` is same-origin validated; no seat selection or token is placed in URLs or logs.
  - Playwright covers guest → sign-in → checkout with preserved selection.
- **Evidence:** E2E test.

#### T-0506 — Payment-window countdown and expiry UX

- **Description:** Make the 10-minute window visible and understandable.
- **Acceptance criteria:**
  - Countdown is based on the server `expiresAt`, not the client clock; remaining time is announced to assistive technology at sensible intervals.
  - At expiry the UI disables payment and states that seats were released; a refresh shows `EXPIRED`.
  - No optimistic confirmation is ever shown.
  - Boundary behaviour verified with the injected clock.
- **Evidence:** Component tests + E2E expiry flow.

#### T-0507 — Concurrency proof

- **Description:** Prove the invariant against a real MongoDB replica set and at load.
- **Acceptance criteria:**
  - I-01..I-08 are implemented with database-state assertions (active seat rows, booking count), not only HTTP codes.
  - I-07: 50 parallel booking creations for the same seat yield exactly 1 success and 49 `409`, with no payment and no orphan rows.
  - k6 seat-rush scenario (200 VUs, 50 creations/s, 20 seats) reports zero double bookings and p95 < 800 ms.
  - Tests run in the CI integration job with no retries; the report is stored with the release.
- **Evidence:** CI report + k6 summary.

### 7.5 Epic Definition of Done

- 50 parallel attempts on one seat produce exactly one success and 49 clean `409`s with no charge (`AC-10`).
- A forced failure after the booking insert leaves no booking, no seat rows and no PNR (`AC-14`).
- The seat map reflects reservations within 5 s (polling) and is keyboard accessible.
- The partial unique index is the only mechanism protecting the invariant; no counter or read-then-write check exists.

---

## 8. EP-06 — Checkout & Payments

**Roadmap phase:** 4 · **Milestone:** M3 (sandbox payment confirmed) · **Effort:** 8.0 pd
**Workstreams:** BE, FE, OPS, TEST

### 8.1 Description and business value

Take money safely. The browser is redirected to SSLCommerz hosted checkout; the server creates the session, validates every callback server-side, and confirms exactly once. This epic implements `ADR-008`, `ADR-009` and the 10-minute expiry/reconciliation jobs. It is the highest-risk area for fraud and financial loss.

### 8.2 Requirements served

`FR-18`–`FR-23`, `UC-05`, `NFR-03`, `NFR-06`, `AC-20`, `AC-22`, `TESTING.md` I-20..I-28, `BUSINESS_LOGIC.md` §6, §11.
Related decisions: `ADR-008`, `ADR-009`, `ADR-011`; business rules `BR-03`, `BR-04`, `BR-07`; open decision `D3` (fee policy, needed before refunds in EP-08).

### 8.3 User stories

- **US-0601** — As a passenger, I want to pay through SSLCommerz and return to a confirmed booking, so that I get a ticket without manual steps.
- **US-0602** — As a passenger, I want to retry a failed payment inside the window, so that a gateway hiccup does not lose my seats.
- **US-0603** — As an operator, I want late or duplicate captures flagged for refund, so that nobody is charged for a seat they do not hold.

### 8.4 Tasks

| ID | Task | Workstream | Priority | Effort | Depends on |
| --- | --- | --- | --- | --- | --- |
| T-0601 | Checkout passenger/contact form and fare summary | FE | High | 1.0 pd | T-0502, T-0504, T-0505 |
| T-0602 | Typed SSLCommerz adapter (init/validate/query) | BE | High | 1.5 pd | T-0105 |
| T-0603 | Payment initiation endpoint | BE | High | 0.75 pd | T-0504, T-0602 |
| T-0604 | Callback and IPN handler with idempotent confirmation | BE | High | 1.5 pd | T-0503, T-0602, T-0603 |
| T-0605 | Payment state machine and exception path | BE | High | 0.75 pd | T-0503, T-0604 |
| T-0606 | Expiry sweeper, reconciler and job lease | BE | High | 1.0 pd | T-0105, T-0504, T-0603, T-0604 |
| T-0607 | My bookings and booking detail UI | FE | High | 1.0 pd | T-0504, T-0603, T-0605 |
| T-0608 | Payment test matrix and sandbox E2E | TEST | High | 0.5 pd | T-0108, T-0601, T-0602, T-0603, T-0604, T-0605, T-0606, T-0607 |

#### T-0601 — Checkout passenger/contact form and fare summary

- **Description:** Collect passenger and contact details for the selected seats and show the authoritative total.
- **Acceptance criteria:**
  - One passenger block per selected seat: name, age, gender, optional ID number; contact email and phone.
  - Validation matches `SRS.md` §7: name 2–80, age 1–120, gender enum, email normalized lowercase, phone normalized to `+8801XXXXXXXXX`.
  - The server total is displayed; `expectedTotalPoisha` is sent only as a consistency check, never as the charged amount.
  - A `409 SEAT_UNAVAILABLE` response keeps the form data, highlights the lost seats and offers a return to the map.
  - Keyboard-only and 360 px pass; axe has no serious/critical issue.
- **Evidence:** E2E submit test; 409 handling test.

#### T-0602 — Typed SSLCommerz adapter

- **Description:** Own the gateway boundary instead of relying on the untyped SDK (`ADR-008`).
- **Acceptance criteria:**
  - A typed interface covers session init, `val_id` validation and query-by-`tranId`, using native `fetch` and `URLSearchParams`.
  - `total_amount = (amountPoisha / 100).toFixed(2)`; `tranId` is `RX-{bookingId}-{attempt}` truncated to 30 characters; currency is `BDT`.
  - 15 s timeout; retry only on connection errors with the **same** `tranId`; fixed gateway host (no user-supplied URL).
  - Status mapping follows `BUSINESS_LOGIC.md` §6.3; raw payloads are redacted (card fields removed) and capped at 8 KB.
  - Fixture tests cover every gateway status and parse the returned amount back to integer poisha **exactly** (no 1-BDT tolerance).
  - Store credentials never appear in logs or client payloads.
- **Evidence:** Adapter unit tests with fixtures; secret-redaction test.

#### T-0603 — Payment initiation endpoint

- **Description:** Create or reuse the payment attempt and return the hosted-checkout URL.
- **Acceptance criteria:**
  - `POST /bookings/:id/payments` requires `PENDING_PAYMENT` and an unexpired window; ownership failure is `404`.
  - An active `INITIATED` attempt is reused; otherwise a new `attempt`/`tranId` is created.
  - The `Payment(INITIATED, tranId)` row is persisted **before** the gateway call; a failed call marks it `FAILED` and permits a new attempt.
  - Returns `paymentId`, `gatewayUrl`, `amountPoisha`, `expiresAt`; the browser never constructs a gateway request.
  - Errors: `409` wrong state, `410` expired, `502 GATEWAY_UNAVAILABLE`; rate limit 5 per 10 min per booking; audit `payment.initiate`.
- **Evidence:** Integration tests I-27; audit row.

#### T-0604 — Callback and IPN handler with idempotent confirmation

- **Description:** One handler for IPN and the three browser returns, with server-side validation before any confirmation.
- **Acceptance criteria:**
  - `POST /payments/ipn` and `/payments/callback/{success,fail,cancel}` share one handler; form body is capped at 256 KB; unknown `tran_id` returns `200` without leaking information.
  - If `verify_sign` is present, the MD5 check runs fail-closed (`400` on mismatch); it is defense in depth, never the only proof.
  - Confirmation requires a successful validation call with `val_id`, `status ∈ {VALID, VALIDATED}`, exact `tran_id`, exact amount in poisha, currency `BDT`, and `store_id` match.
  - `risk_level == 1` never auto-confirms; it becomes an exception for review.
  - Confirmation transaction: payment → `SUCCESS`, booking → `CONFIRMED` (conditional on `PENDING_PAYMENT`). Duplicate IPNs are no-ops. Ticket issuance is a seam invoked by this transaction but implemented in T-0701 (Sprint 7), so this task is testable before ticketing exists.
  - IPN responds `200 text/plain "OK"`; browser callbacks return `303` to the booking page with a **non-authoritative** hint query param.
- **Evidence:** Integration tests I-20..I-25; duplicate replay test.

#### T-0605 — Payment state machine and exception path

- **Description:** Explicit, guarded transitions for every payment outcome.
- **Acceptance criteria:**
  - Every transition is a conditional update on the current status; illegal transitions return `STATE_CONFLICT` and never move backwards.
  - Late or duplicate capture after `EXPIRED`/`CANCELLED` → `PAYMENT_EXCEPTION` + refund task + alert; never `CONFIRMED`.
  - The gateway status mapping table is implemented and unit-tested for every status, including `INVALID_TRANSACTION` and unreachable validation.
  - Audit events `payment.validate`, `payment.success`, `payment.fail`, `booking.exception` include `requestId`.
- **Evidence:** State-machine unit tests; exception integration test I-24.

#### T-0606 — Expiry sweeper, reconciler and job lease

- **Description:** Background jobs that keep inventory and payments consistent without manual intervention.
- **Acceptance criteria:**
  - Sweeper every 20 s moves `PENDING_PAYMENT` past `expiresAt` to `EXPIRED`, releases seats and audits once; two replicas cannot double-apply.
  - Reconciler every 5 min queries `INITIATED`/`PENDING` payments older than 20 min by `tranId` and feeds results through the same confirmation path; no gateway record → `EXPIRED`.
  - `jobleases` prevents overlapping execution; `/health/ready` exposes last-run age; a stale job returns `503`.
  - `GET /admin/payments/exceptions` and `POST /admin/payments/:id/reconcile` behave per `API_SPECIFICATION.md` §4.5–4.6.
  - Integration tests: I-09, I-23; run metrics exposed.
- **Evidence:** Job tests; ready-check behaviour.

#### T-0607 — My bookings and booking detail UI

- **Description:** The passenger's view of the booking lifecycle.
- **Acceptance criteria:**
  - List uses cursor pagination, status filter and newest-first order; detail shows payment summary and PNR.
  - `PENDING_PAYMENT` shows the countdown and a retry-payment action; `CONFIRMED` shows the ticket link; `EXPIRED`/`CANCELLED` explains why and the next step.
  - Foreign booking returns `404` in the UI; no PII beyond the owner's own booking is rendered; responses are `no-store`.
  - Staff/admin variants respect roles and show only what `SECURITY.md` §4 allows.
  - Playwright flows 2–5 pass.
- **Evidence:** E2E flows; role-based UI test.

#### T-0608 — Payment test matrix and sandbox E2E

- **Description:** Prove the gateway contract and the abuse cases before moving on.
- **Acceptance criteria:**
  - I-20..I-28 pass: valid callback, duplicate IPN, forged amount, timeout, late success, bad signature, risk level, repeated initiation, invalid transaction. At this stage I-20 asserts the booking/payment outcome; its ticket and email assertions are completed by T-0701 and T-0903.
  - Staging E2E covers success, failure, cancel, duplicate IPN and late IPN (public tunnel for callbacks).
  - Database assertions confirm exactly one confirmation and one successful payment per booking; duplicates change nothing. (Ticket uniqueness is asserted once ticketing lands in T-0701/T-0704.)
  - Results are published with the release; no retries are used to hide flakiness.
- **Evidence:** CI matrix + staging E2E report.

### 8.5 Epic Definition of Done

- A sandbox card payment confirms exactly one booking and one payment.
- A forged `success_url` without a valid `val_id` never confirms (`AC-20`); duplicate IPNs create no second confirmation. Exactly one ticket per booking is proven in EP-07 (`AC-22`).
- Expired bookings release seats; late captures create a refund task and never confirm.
- The reconciler resolves a stuck payment without manual intervention.

---

## 9. EP-07 — Ticketing & Verification

**Roadmap phase:** 5 (part 1) · **Milestone:** M4 · **Effort:** 3.5 pd
**Workstreams:** BE, FE, SEC, TEST

### 9.1 Description and business value

Produce a verifiable ticket the moment a payment confirms: a signed payload, a QR that never leaks through logs, and a PDF rendered on demand. Verification must work at a gate and must reject tampering. This implements `ADR-010` and `SECURITY.md` §8.

### 9.2 Requirements served

`FR-24`, `FR-25`, `FR-26`, `UC-06`, `UC-08`, `AC-50`, `BUSINESS_LOGIC.md` §8, `SECURITY.md` §8.
Related decisions: `ADR-010`; `NFR-08` (verifier accessibility).

### 9.3 User stories

- **US-0701** — As a passenger, I want a PDF ticket with a QR I can show at the gate, so that boarding is fast.
- **US-0702** — As gate staff, I want to verify a ticket and see whether it is valid, cancelled or out of window, so that forged or reused tickets are rejected.
- **US-0703** — As a passenger, I want to download my ticket again, so that I do not depend on the confirmation email.

### 9.4 Tasks

| ID | Task | Workstream | Priority | Effort | Depends on |
| --- | --- | --- | --- | --- | --- |
| T-0701 | Ticket issuance and Ed25519 signing | BE | High | 1.0 pd | T-0503, T-0604 |
| T-0702 | QR token and on-demand PDF endpoint | BE | High | 0.75 pd | T-0701 |
| T-0703 | Public verification API and page | FE | High | 1.0 pd | T-0106, T-0701, T-0702 |
| T-0704 | Ticket tamper test suite | TEST | High | 0.75 pd | T-0701, T-0702, T-0703 |

#### T-0701 — Ticket issuance and Ed25519 signing

- **Description:** Create exactly one signed ticket per confirmed booking, inside the confirmation transaction.
- **Acceptance criteria:**
  - Ticket document matches `DATABASE_DESIGN.md` §3.14; `{bookingId:1}` unique guarantees one ticket per booking.
  - Canonical payload is exactly `BUSINESS_LOGIC.md` §8.1 (`v`, `kid`, `ticketId`, `bookingId`, `pnr`, `tripId`, `seatIds`, `issuedAt`), keys sorted, no whitespace.
  - Signature is `base64url(Ed25519.sign(sha256(canonicalJson)))`; private key is loaded from the secret store at boot and never logged.
  - `kid` supports rotation; a second key can verify during an overlap window.
  - Duplicate confirmation produces no second ticket; a tampered payload fails verification (`AC-50`).
- **Evidence:** Unit vector + duplicate-confirmation test.

#### T-0702 — QR token and on-demand PDF endpoint

- **Description:** Render the ticket as a PDF with a QR that encodes a fragment URL.
- **Acceptance criteria:**
  - `GET /bookings/:id/ticket` returns `application/pdf` only for `CONFIRMED`; owner/staff/admin allowed, foreign → `404`, wrong status → `409`.
  - PDF includes PNR, trip, passenger names, seats, fare paid, QR and a non-transferable notice; content is escaped, no user HTML.
  - QR encodes `https://<web>/verify#<token>` — the token is in the **fragment**, so it is never sent in a request line or Referer.
  - Headers: `Cache-Control: private, no-store`, `Content-Disposition: attachment; filename="ticket-{pnr}.pdf"`.
  - PDF is regenerated per request and never stored; a text-extraction test checks required fields.
- **Evidence:** PDF text test; header assertions.

#### T-0703 — Public verification API and page

- **Description:** A minimal-disclosure verifier for staff and the public.
- **Acceptance criteria:**
  - `GET /tickets/verify?token=` returns PNR, status, trip summary and passenger name/seat only — never email, phone, ID number or payment data.
  - Order: signature → ticket/booking status → `serviceDate` window. Invalid signature → `400 INVALID_TICKET`; cancelled shows `CANCELLED`; out-of-window returns an explicit reason.
  - The page reads the token from the URL fragment, calls the API, and renders valid / tampered / cancelled / out-of-window states clearly.
  - Verification is read-only: repeated scans produce no writes and no boarding marks.
  - axe passes; Playwright flow 9 covers all four states.
- **Evidence:** E2E + accessibility report.

#### T-0704 — Ticket tamper test suite

- **Description:** Adversarial tests that prove the signature cannot be forged or altered.
- **Acceptance criteria:**
  - Cases: bit-flipped payload, wrong key, truncated token, replayed token, tampered `seatIds`, expired/out-of-window ticket.
  - Each case asserts the documented response and that no state changed.
  - A golden canonical payload and signature vector (test-only key) are committed.
  - Runs in CI with no retries; a failure blocks merge.
- **Evidence:** CI security job.

### 9.5 Epic Definition of Done

- A confirmed booking downloads a PDF whose QR verifies on a phone and in the verifier page.
- Tampering with the payload, signature or seat list fails with `INVALID_TICKET` (`AC-50`).
- The token never appears in server logs, Referer headers or analytics.
- Verification is read-only and returns no PII beyond name and seat.

---

## 10. EP-08 — Cancellation, Refunds & Trip Cancellation

**Roadmap phase:** 5 (part 2) · **Milestone:** M4 · **Effort:** 2.5 pd
**Workstreams:** BE, FE, SEC, TEST

### 10.1 Description and business value

Handle change of plans and operator disruptions without losing money or inventory. Passenger cancellation applies the 24-hour policy, releases seats immediately and records refund eligibility; an admin records the manual refund. Trip cancellation processes every affected booking in resumable chunks. This implements `BUSINESS_LOGIC.md` §7 and `ADR-013`.

### 10.2 Requirements served

`FR-30`–`FR-34`, `FR-43`, `FR-45`, `UC-07`, `UC-11`, `UC-12`, `AC-30`, `TESTING.md` I-08, I-24, E2E 6/8/10.
Related decisions: `ADR-013`, `ADR-017`; open decision `D3` (fee policy).

### 10.3 User stories

- **US-0801** — As a passenger, I want to cancel ≥ 24 h before departure and know whether I am refund-eligible, so that plans can change.
- **US-0802** — As an admin, I want to cancel a trip and queue refunds, so that affected passengers are handled consistently.
- **US-0803** — As an admin, I want refunds recorded with a reference, so that finance can reconcile.

### 10.4 Tasks

| ID | Task | Workstream | Priority | Effort | Depends on |
| --- | --- | --- | --- | --- | --- |
| T-0801 | Passenger cancellation with 24 h policy and seat release | BE | High | 0.5 pd | T-0504, T-0605 |
| T-0802 | Admin manual refunds and refund queue | BE | High | 0.75 pd | T-0103, T-0204, T-0605, T-0801 |
| T-0803 | Admin trip cancellation (chunked, resumable) | BE | High | 0.5 pd | T-0301, T-0401, T-0801 |
| T-0804 | Cancellation, refund and trip-cancel tests | TEST | High | 0.25 pd | T-0801, T-0802, T-0803 |
| T-0805 | Admin/staff booking search, detail and reprint | FE | Medium | 0.5 pd | T-0207, T-0504, T-0702 |

#### T-0801 — Passenger cancellation with 24 h policy and seat release

- **Description:** The passenger-facing cancellation transition.
- **Acceptance criteria:**
  - `POST /bookings/:id/cancel` accepts a reason of 3–280 characters and applies to `CONFIRMED` and `PENDING_PAYMENT`.
  - `CONFIRMED` with `departureAt - now ≥ 24 h` → `CANCELLED`, `refundEligible=true`, `refundReason=PASSENGER_CANCEL`; under 24 h → `CANCELLED`, `refundEligible=false`.
  - Unpaid cancellation releases seats and records no refund (`FR-33`); the status transition follows `BUSINESS_LOGIC.md` §3 (`PENDING_PAYMENT → CANCELLED`) — see G-13.
  - One transaction: conditional status update + `BookingSeat.updateMany(active:false)`; seats are reusable immediately (I-08); audit `booking.cancel`.
  - Boundary tests at 25 h/23 h and exact ±1 s (`AC-30`); double cancel → `409 STATE_CONFLICT`.
- **Evidence:** Integration tests; audit row.

#### T-0802 — Admin manual refunds and refund queue

- **Description:** Record a refund executed outside the system, with idempotency and audit.
- **Acceptance criteria:**
  - `POST /admin/bookings/:id/refunds` requires admin and an `Idempotency-Key`; allowed only for `CANCELLED`/`PAYMENT_EXCEPTION` with `refundEligible=true`.
  - `amountPoisha ≤ payment.amountPoisha`; `method` is `MANUAL` only (`GATEWAY` feature-flagged off); note ≤ 280 characters.
  - Refund row uses a unique `refundTransId` (`RF-{bookingId}-{n}`), records `processedBy`; booking → `REFUNDED`; payment → `REFUNDED`/`PARTIALLY_REFUNDED`.
  - Refund queue lists eligible bookings with age and amount; rows are immutable and a reversal creates a new adjustment record.
  - Tests: amount cap, duplicate key replay, role enforcement, audit `refund.create`/`refund.complete`.
- **Evidence:** Integration tests; queue query output.

#### T-0803 — Admin trip cancellation (chunked, resumable)

- **Description:** Cancel a trip and every booking on it without a long transaction.
- **Acceptance criteria:**
  - `POST /admin/trips/:id/cancel` requires a reason; the trip is marked `CANCELLED` **first** so no new booking can be created, then bookings are cancelled in chunks of 200 per transaction.
  - Affected `PENDING_PAYMENT`/`CONFIRMED` bookings become `CANCELLED`, seats are released, and `refundEligible=true` + `TRIP_CANCELLED` is set **only for bookings that were charged**.
  - Returns `202` with the affected count; progress visible via trip detail/audit; re-running resumes and is idempotent.
  - A 500-booking fixture completes with every booking cancelled exactly once; 2k bookings complete under 60 s in the load test.
  - Cancellation emails are queued through the outbox (EP-09).
- **Evidence:** Integration test + resumability test.

#### T-0804 — Cancellation, refund and trip-cancel tests

- **Description:** Formalize the policy and race coverage.
- **Acceptance criteria:**
  - `AC-30` boundary, I-08 reuse, C7/C8/C9 races, refund cap, and trip-cancel chunking/resume are automated.
  - Assertions cover refund queue contents and audit rows, and prove seats are never released twice.
  - Tests run in CI with no retries.
- **Evidence:** CI report.

#### T-0805 — Admin/staff booking search, detail and reprint

- **Description:** Give operators the read access they need without granting refund or pricing rights.
- **Acceptance criteria:**
  - `GET /admin/bookings` filters by `q` (PNR/email/phone, min 3 chars), `tripId`, `status`, dates, with cursor pagination; `GET /admin/bookings/:id` adds payment, refunds and audit summary.
  - `counter_staff` is read-only; attempt to mutate returns `403`. Admin sees the same data plus actions.
  - Reprint uses the ticket PDF endpoint and produces the same content as the passenger download.
  - Unknown/foreign PNR → `404`; masked contact fields in lists per `SECURITY.md` §9.
  - Playwright flow 10 passes.
- **Evidence:** E2E + role tests.

### 10.5 Epic Definition of Done

- Cancelling 25 h before departure sets `refundEligible=true`; 23 h sets `false` (`AC-30`).
- Seats are released before any refund work and can be rebooked immediately.
- An admin can record a refund with a unique reference; rows are never edited.
- Trip cancellation is chunked, resumable, audited and populates the refund queue exactly once per booking.

---

## 11. EP-09 — Transactional Notifications

**Roadmap phase:** 5 (part 3) · **Milestone:** M4 · **Effort:** 1.0 pd
**Workstreams:** BE, OPS, TEST

### 11.1 Description and business value

Send confirmation, cancellation and refund emails through an outbox so a provider outage never blocks a payment confirmation (`ADR-018`). Email is best-effort (`Should`), but the in-app ticket always remains authoritative.

### 11.2 Requirements served

`FR-50`, `FR-51`, `ADR-018`, `DATABASE_DESIGN.md` §3.17, `SYSTEM_DESIGN.md` §7.

### 11.3 User stories

- **US-0901** — As a passenger, I want a confirmation email with my ticket, so that I have a record even if I close the tab.
- **US-0902** — As a passenger, I want cancellation and refund emails, so that I know the outcome.

### 11.4 Tasks

| ID | Task | Workstream | Priority | Effort | Depends on |
| --- | --- | --- | --- | --- | --- |
| T-0901 | Email outbox model and templates | BE | Medium | 0.5 pd | T-0503, T-0604 |
| T-0902 | Outbox retry job and health signal | BE | Medium | 0.25 pd | T-0606, T-0901 |
| T-0903 | Notification tests | TEST | Medium | 0.25 pd | T-0901, T-0902 |

#### T-0901 — Email outbox model and templates

- **Description:** Store an email intent in the same transaction as the state change, then render from a template.
- **Acceptance criteria:**
  - `emailoutbox` matches `DATABASE_DESIGN.md` §3.17; a row is written in the confirmation/cancellation transaction with `bookingId`, never a PDF binary.
  - Templates exist for `BOOKING_CONFIRMED`, `BOOKING_CANCELLED`, `TRIP_CANCELLED`, `REFUND_COMPLETED`; plain text + HTML, escaped literals.
  - Provider and sender domain come from `D1`; no PII beyond the recipient in provider metadata.
  - Template unit tests render every template with fixtures.
- **Evidence:** Rendered snapshots.

#### T-0902 — Outbox retry job and health signal

- **Description:** Deliver queued email with backoff and visibility.
- **Acceptance criteria:**
  - Job runs every 30 s, sends due rows with exponential backoff, max 5 attempts, then marks `FAILED`.
  - `providerMessageId`, `sentAt`, `attempts` are stored; failures appear in metrics and `/health/ready` freshness.
  - Delivery never blocks the payment transaction; two replicas cannot send the same row twice (lease + conditional update).
  - Integration test with a stub provider: transient failure then success; permanent failure stops at 5.
- **Evidence:** Job test + metrics.

#### T-0903 — Notification tests

- **Description:** Prove the user-visible promises without relying on a real inbox.
- **Acceptance criteria:**
  - Confirmation email observed within 60 s in staging (`FR-50`); cancellation and trip-cancel emails; refund-completed email.
  - Duplicate IPN produces no duplicate confirmation email.
  - No PII or ticket token in application logs; template snapshots stable.
- **Evidence:** Staging smoke + test inbox.

### 11.5 Epic Definition of Done

- A confirmed booking produces exactly one confirmation email with a working ticket link.
- Cancellation and trip-cancellation emails are queued and delivered, with retries visible.
- Email failure never changes the booking state and never blocks a payment.

---

## 12. EP-10 — Security, Observability & Accessibility Hardening

**Roadmap phase:** 6 · **Milestone:** M5 (production ready) · **Effort:** 5.0 pd
**Workstreams:** SEC, OPS, TEST, FE, BE

### 12.1 Description and business value

Move from "works" to "safe to operate": execute the launch security checklist, verify headers/CSRF/rate limits, prove audit and PII handling, add tracing/metrics/alerts, run load and accessibility passes, and prove a restore. This epic is the gate before launch.

### 12.2 Requirements served

`NFR-02`, `NFR-05`, `NFR-06`, `NFR-07`, `NFR-08`, `NFR-09`, `SECURITY.md` §13, `TESTING.md` §8–§10, `SYSTEM_DESIGN.md` §11.1, §12.
Related decisions: `ADR-016`; open decision `D7`.

### 12.3 User stories

- **US-1001** — As the operator, I want alerts and dashboards for payment and job health, so that incidents are caught before customers report them.
- **US-1002** — As a security reviewer, I want the launch checklist evidenced, so that we can sign off ASVS L2.
- **US-1003** — As a passenger using a keyboard or screen reader, I want to complete search, seat selection and checkout, so that the service is usable.

### 12.4 Tasks

| ID | Task | Workstream | Priority | Effort | Depends on |
| --- | --- | --- | --- | --- | --- |
| T-1001 | Execute the security acceptance checklist | SEC | High | 0.5 pd | T-0204, T-0604, T-0802, T-0902 |
| T-1002 | Headers, cookies, CSP and rate-limit verification | SEC | High | 0.5 pd | T-0106, T-0203, T-0204, T-0606 |
| T-1003 | Audit coverage, audit-log query and PII redaction review | SEC | High | 0.5 pd | T-0105, T-0302, T-0504, T-0802 |
| T-1004 | OpenTelemetry, dashboards and alerts | OPS | High | 1.0 pd | T-0105, T-0606, T-0902 |
| T-1005 | k6 load/soak and query-plan review | TEST | High | 0.75 pd | T-0402, T-0504, T-0603 |
| T-1006 | Accessibility and compatibility pass | FE | High | 0.5 pd | T-0403, T-0502, T-0601 |
| T-1007 | Backup restore drill | OPS | High | 0.5 pd | T-0109 |
| T-1008 | Operational runbooks | OPS | High | 0.5 pd | T-0202, T-0605, T-0701, T-0803 |
| T-1009 | ZAP baseline and dependency audit | SEC | High | 0.25 pd | T-1001, T-1002 |

#### T-1001 — Execute the security acceptance checklist

- **Description:** Run every item in `SECURITY.md` §13 and collect evidence.
- **Acceptance criteria:**
  - Each checklist item has an owner, evidence link and pass/fail; exceptions need an accepted-risk record.
  - ASVS L2 review covers auth, booking and payment paths; IDOR/role matrix and CSRF/origin suites are green.
  - Sandbox abuse matrix passes (success, fail, cancel, duplicate IPN, late IPN, amount mismatch, bad signature).
  - Ticket tamper tests, rate-limit verification, secret scan and header checks are green.
  - Sign-off recorded before the launch sprint.
- **Evidence:** Signed checklist.

#### T-1002 — Headers, cookies, CSP and rate-limit verification

- **Description:** Verify the browser-facing hardening in a staging-like deployment.
- **Acceptance criteria:**
  - HSTS, CSP (nonce-based, no inline scripts), `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors 'none'` are present on web and API; no console CSP violations on key pages.
  - Cookie flags are correct on the localhost pair; CORS rejects unknown origins; mutating requests without a trusted Origin are rejected. Preview deployments use bearer mode and are not accepted as proof of the cookie flow.
  - Rate limits from `API_SPECIFICATION.md` §1.4 return `429` with `Retry-After`; the rate-limit store is documented (see G-01).
  - Automated header assertions run in Playwright.
- **Evidence:** Header test report; CSP console capture.

#### T-1003 — Audit coverage, audit-log query and PII redaction review

- **Description:** Prove that every mutation is attributable and that logs/responses do not leak PII.
- **Acceptance criteria:**
  - Every event in `BUSINESS_LOGIC.md` §13 is emitted with actor, entity, before/after, `requestId` and timestamp.
  - `GET /admin/audit-logs` (filters + cursor, admin-only, append-only) is implemented per `API_SPECIFICATION.md` §4.10; there is no write endpoint.
  - Audit retention is 2 years via TTL; rows are never updated or deleted through the app.
  - Sampled logs and error responses contain no email, phone, ID number, token, secret or card field; a fixture-based redaction test passes.
  - `D7` retention decision is reflected or explicitly deferred with a compensating control.
- **Evidence:** Audit event test + log sample review.

#### T-1004 — OpenTelemetry, dashboards and alerts

- **Description:** Make the system observable before real money flows.
- **Acceptance criteria:**
  - OTel traces for HTTP and Mongo propagate `traceId`; pino logs include `requestId` and a non-PII `userId`.
  - Metrics exist for request rate/latency/errors, seat conflicts, booking funnel, payment outcomes, sweeper lag and job failures.
  - Alerts from `SYSTEM_DESIGN.md` §12 are configured and fired in a drill (5xx rate, p95, payment validation spike, stuck payments, sweeper lag, DB connections, certificate expiry).
  - Dashboards are linked from the runbook.
- **Evidence:** Alert drill screenshots; dashboard links.

#### T-1005 — k6 load/soak and query-plan review

- **Description:** Prove the NFR targets and that hot queries use indexes.
- **Acceptance criteria:**
  - Scenarios from `TESTING.md` §8 run at NFR-03 load: seat rush, search, checkout funnel, duplicate callbacks, admin bulk cancel, 2 h soak.
  - Results meet NFR-02 (p95 read ≤ 300 ms, booking write ≤ 800 ms) with zero double bookings and one confirmation per booking.
  - `explain` shows expected indexes for search, seat map, booking creation, sweeper and refund queue; no `COLLSCAN` on hot paths.
  - The report includes environment, build SHA and date.
- **Evidence:** Committed performance report.

#### T-1006 — Accessibility and compatibility pass

- **Description:** Validate the public and checkout experience, not just the markup.
- **Acceptance criteria:**
  - axe reports zero serious/critical issues on search, seat map, checkout and verification.
  - Keyboard-only purchase is possible end to end; screen-reader pass covers seat map, countdown and errors; contrast and focus states are validated.
  - 360 px layout and last-2-versions of Chrome/Edge/Firefox/Safari are checked (NFR-11).
  - Findings are fixed or tracked with severity; the report is signed.
- **Evidence:** Accessibility report.

#### T-1007 — Backup restore drill

- **Description:** Prove the RPO/RTO claims instead of assuming them.
- **Acceptance criteria:**
  - Restore the latest Atlas snapshot/PITR into staging, run the smoke suite, and record the duration.
  - Restore completes within RTO 1 h and data loss stays within RPO 5 min for the drill.
  - Steps, credential handling and verification queries are documented; production is never overwritten.
  - A drill record is stored with date, snapshot used and participants.
- **Evidence:** Drill record.

#### T-1008 — Operational runbooks

- **Description:** Give on-call a tested procedure for the scenarios the design calls out.
- **Acceptance criteria:**
  - Runbooks exist for payment exceptions, trip cancellation, ticket key rotation, session revocation, gateway outage and refund backlog.
  - Each has trigger, owner, steps, verification and rollback/escalation.
  - A dry run is performed by someone who did not write the runbook; gaps are fixed.
  - No secrets are stored in the repo; links are in the on-call doc.
- **Evidence:** Dry-run notes.

#### T-1009 — ZAP baseline and dependency audit

- **Description:** Last automated security sweep before launch.
- **Acceptance criteria:**
  - ZAP baseline against staging has no high findings; mediums are triaged with owners and dates.
  - `npm audit --audit-level=high` and gitleaks are clean; no untrusted postinstall scripts.
  - Results are recorded with build SHA and re-run before go-live.
- **Evidence:** ZAP report + audit output.

### 12.5 Epic Definition of Done

- All `SECURITY.md` §13 items pass or have an approved accepted-risk record.
- No high/critical security finding remains; restore drill completes under 1 h.
- p95 targets and NFR-03 load are met; alerts have been observed firing.
- Accessibility and compatibility reports are signed.

---

## 13. EP-11 — Deployment, Operations & Launch

**Roadmap phase:** 7 · **Milestone:** M6 (live) · **Effort:** 4.0 pd
**Workstreams:** OPS, BE, FE, SEC, DOCS

### 13.1 Description and business value

Move from a hardened staging system to a live service: production infrastructure, real gateway credentials, the real catalogue, operator UAT and a week of hypercare. The exit is the PRD's definition of launch: a real ticket sold, verified and refunded if requested.

### 13.2 Requirements served

`PRD.md` §12 (release criteria), `NFR-04`, `NFR-05`, `NFR-07`, `SYSTEM_DESIGN.md` §11, `TESTING.md` §11, `SECURITY.md` §12.

### 13.3 User stories

- **US-1101** — As the operator, I want a production deployment with backups and runbooks, so that we can sell real tickets safely.
- **US-1102** — As the team, I want UAT and hypercare, so that launch issues are caught and fixed quickly.

### 13.4 Tasks

| ID | Task | Workstream | Priority | Effort | Depends on |
| --- | --- | --- | --- | --- | --- |
| T-1101 | Production infrastructure | OPS | High | 1.0 pd | T-0109, T-0203, T-1007 |
| T-1102 | Production gateway configuration | OPS | High | 0.5 pd | T-0602, T-1101 |
| T-1103 | Production catalogue seed/migration | OPS | High | 0.75 pd | T-0302, T-0303, T-0304, T-0401, T-1101 |
| T-1104 | Operator UAT | TEST | High | 1.0 pd | T-1001, T-1002, T-1003, T-1004, T-1005, T-1006, T-1007, T-1008, T-1009, T-1102, T-1103 |
| T-1105 | Go-live | OPS | High | 0.5 pd | T-1104 |
| T-1106 | Week-1 hypercare | OPS | Medium | 0.25 pd | T-1105 |

#### T-1101 — Production infrastructure

- **Description:** Provision the production topology described in `SYSTEM_DESIGN.md` §11.
- **Acceptance criteria:**
  - Atlas M10+ 3-node replica set with PITR, daily snapshots, least-privilege users, IP allowlist and encryption at rest.
  - Web on Vercel; API on a container host with 2+ instances; `app.` and `api.` share one parent domain with TLS.
  - Secrets live in the host secret store; no secret in the repo or image; `.env.example` lists every production variable name.
  - DNS, health checks, log drain and uptime monitoring are configured; rollback steps documented.
  - **Cookie go-live gate:** on the real parent domain, sign in at `https://app.<domain>` against `https://api.<domain>`, assert the `__Secure-` parent-domain cookie is set with `HttpOnly`, `Secure`, `SameSite=Lax`, and that a protected API call and a protected page both work. A failure blocks go-live; do not fall back to bearer mode in production.
- **Evidence:** Infrastructure checklist + health checks + the signed cookie-gate result.

#### T-1102 — Production gateway configuration

- **Description:** Switch from sandbox to live SSLCommerz safely.
- **Acceptance criteria:**
  - Live store credentials are in the secret store; sandbox flag is off; callback/IPN URLs point to the production API over TLS.
  - Refund/callback IP allowlist is configured if required by the gateway; sandbox and live credentials are separated.
  - A controlled live verification is approved by the operator (low-value or operator-approved test); no real card data touches the platform.
  - Credential rotation and break-glass steps are documented.
- **Evidence:** Configuration checklist + callback log.

#### T-1103 — Production catalogue seed/migration

- **Description:** Load the real timetable and fares.
- **Acceptance criteria:**
  - Stations, routes, stops, trains, coaches/seats, schedules and fares are loaded by reviewed, idempotent scripts; no manual DB edits.
  - Every published route has complete fares ≥ 1000 poisha; validation blocks incomplete data (`FR-42`).
  - Trip generation fills the agreed horizon (`D6`); a spot-check of three routes matches the operator's timetable.
  - The migration is rehearsed in staging and logged.
- **Evidence:** Migration log + spot-check sheet.

#### T-1104 — Operator UAT

- **Description:** Execute the manual checklist with the operator on production-like data.
- **Acceptance criteria:**
  - `TESTING.md` §11 is executed end to end: sandbox/live-approved payment, failure/cancel, IPN, PDF/QR, cancellation boundary, admin flows, trip cancel, restore.
  - Every item is signed; defects are triaged; no open S1/S2 remains.
  - Accepted risks (including `SECURITY.md` §14) are recorded and acknowledged by the operator.
  - Operator sign-off is recorded.
- **Evidence:** UAT sign-off sheet.

#### T-1105 — Go-live

- **Description:** Cut over and confirm the first real purchase.
- **Acceptance criteria:**
  - DNS cutover, monitoring, on-call rota, status page and support queue are live.
  - Production smoke suite passes (read-only + health); the first real booking is observed from search to confirmed ticket.
  - Rollback and feature flags are tested; the incident channel is open.
  - All `PRD.md` §12 release criteria are green.
- **Evidence:** Launch checklist.

#### T-1106 — Week-1 hypercare

- **Description:** Watch the real funnel and fix launch issues without widening scope.
- **Acceptance criteria:**
  - Daily review of funnel, payment exceptions, refund queue, error budget and support contacts.
  - Any S1 incident gets a hotfix, a regression test and a postmortem within 5 working days.
  - Baseline metrics against `PRD.md` §11 are recorded; follow-ups are filed as new tasks, not silent scope.
  - Exit criteria for hypercare are agreed with the lead.
- **Evidence:** Hypercare report.

### 13.5 Epic Definition of Done

- First real ticket sold, verified and (if requested) refunded in production.
- Alerts fire correctly; no S1 incident in week 1.
- Runbooks, on-call rota and status page are in use.

---

## 14. Requirement traceability

### 14.1 Functional requirements

| Requirement | Epic / primary tasks |
| --- | --- |
| FR-01, FR-02, FR-03 | EP-04 · T-0402, T-0403 |
| FR-04 | EP-04 · T-0402; EP-05 · T-0501, T-0502 |
| FR-10 | EP-02 · T-0204, T-0206; EP-05 · T-0504 |
| FR-11 | EP-05 · T-0504, T-0507 |
| FR-12 | EP-05 · T-0504, T-0506; EP-06 · T-0606 |
| FR-13, FR-14 | EP-05 · T-0504; EP-06 · T-0601 |
| FR-15 | EP-03 · T-0304; EP-05 · T-0504 |
| FR-16 | EP-05 · T-0503, T-0504 |
| FR-17 | EP-06 · T-0606 |
| FR-18 | EP-06 · T-0603 |
| FR-19 | EP-06 · T-0605, T-0607 |
| FR-20 | EP-06 · T-0602, T-0603 |
| FR-21 | EP-06 · T-0604 |
| FR-22 | EP-06 · T-0604; EP-07 · T-0701 |
| FR-23 | EP-06 · T-0605 |
| FR-24 | EP-07 · T-0701, T-0702 |
| FR-25 | EP-07 · T-0703, T-0704 |
| FR-26 | EP-02 · T-0209; EP-07 · T-0702, T-0703 |
| FR-30, FR-31, FR-33 | EP-08 · T-0801 |
| FR-32 | EP-08 · T-0802 |
| FR-34 | EP-08 · T-0803 |
| FR-40 | EP-03 · T-0302, T-0303, T-0305 |
| FR-41 | EP-04 · T-0401 |
| FR-42 | EP-03 · T-0304; EP-04 · T-0401 |
| FR-43, FR-45 | EP-08 · T-0805 |
| FR-44 | EP-03 · T-0302–T-0304; EP-08 · T-0802; EP-10 · T-1003 |
| FR-50, FR-51 | EP-09 · T-0901, T-0902, T-0903 |

### 14.2 Non-functional requirements

| Requirement | Epic / primary tasks |
| --- | --- |
| NFR-01 | EP-05 · T-0504, T-0507; EP-10 · T-1005 |
| NFR-02 | EP-04 · T-0402; EP-05 · T-0501; EP-10 · T-1005 |
| NFR-03 | EP-10 · T-1005; EP-11 · T-1101 |
| NFR-04 | EP-10 · T-1004; EP-11 · T-1101 |
| NFR-05 | EP-10 · T-1007; EP-11 · T-1101 |
| NFR-06 | EP-02 · T-0204; EP-06 · T-0604; EP-10 · T-1001, T-1009 |
| NFR-07 | EP-10 · T-1003, T-1007 |
| NFR-08 | EP-05 · T-0502; EP-06 · T-0601; EP-07 · T-0703; EP-10 · T-1006 |
| NFR-09 | EP-01 · T-0105; EP-10 · T-1004 |
| NFR-10 | EP-01 · T-0106; EP-04 · T-0403 |
| NFR-11 | EP-04 · T-0403; EP-05 · T-0502; EP-06 · T-0601; EP-10 · T-1006 |
| NFR-12 | EP-01 · T-0102, T-0103, T-0108 |

### 14.3 Acceptance criteria coverage

Only acceptance criteria actually defined in `SRS.md` §12 are listed. `AC-01..AC-03`, `AC-15..AC-17`, `AC-21`, `AC-23..AC-26`, `AC-31..AC-33`, `AC-40..AC-44`, `AC-46..AC-47` are **referenced but not defined** in the SRS (see G-02).

| Criterion | Task(s) |
| --- | --- |
| AC-10 | T-0507 |
| AC-14 | T-0504, T-0507 |
| AC-20 | T-0604 |
| AC-22 | T-0604, T-0701 |
| AC-30 | T-0801, T-0804 |
| AC-45 | T-0401 |
| AC-50 | T-0701, T-0704 |

---

## 15. Assumptions and open items

These are **not resolved** by this plan. They are visible here so they can be closed consciously; see `DEPENDENCY_MAP.md` §6 for the blocker view.

### 15.1 Planning assumptions

| ID | Assumption | If false |
| --- | --- | --- |
| PA-1 | Team is 2 full-stack engineers + part-time reviewer, as stated in `IMPLEMENTATION_ROADMAP.md`. | Sprint capacity changes; see `SPRINT_PLAN.md` §6. |
| PA-2 | Calendar is relative (Sprint N), not fixed dates; the roadmap's 9–10 week shape is the reference. | Timeline shifts; task order stays valid. |
| PA-3 | External accounts (Atlas, Vercel/API host, SSLCommerz sandbox + live, Resend) can be opened in Phase 0/1. | Sprints 5–6 and 10 block; see blocker table. |
| PA-4 | One operator, whole-journey booking, static seat layout (`A1`–`A3`, `A12`). | Scope change requiring an ADR and a new epic. |
| PA-5 | No pre-checkout seat hold; reservation starts at booking creation (`ADR-020`). | A separate hold collection and expiry job would be added (new ADR). |
| PA-6 | Manual refunds only; gateway refund is feature-flagged off (`ADR-013`). | EP-08 and T-1102 grow; new gateway refund tasks. |
| PA-7 | Email is best-effort; in-app ticket is authoritative (`ADR-018`). | Email would become a blocking dependency and an S1 path. |

### 15.2 Gaps found while planning (do not silently implement)

| ID | Gap | Effect on this plan | Suggested owner |
| --- | --- | --- | --- |
| G-01 | `API_SPECIFICATION.md` §1.4 says rate-limit counters live in MongoDB, but `DATABASE_DESIGN.md` defines no collection/index for the API's own limiter (only Better Auth's optional `rateLimit`). | T-0204 must choose a store; T-1002 cannot verify without a schema. Add the collection/index to `DATABASE_DESIGN.md` before implementation. | Backend + DBA |
| G-02 | Many SRS acceptance-criteria IDs are referenced but never defined (see §14.3). | Task acceptance criteria rely on `TESTING.md` test IDs; traceability to AC IDs is incomplete. Define the missing ACs in `SRS.md` §12. | Product + QA |
| G-03 | `IMPLEMENTATION_ROADMAP.md` Phase 2.5 requires a per-class availability snapshot before Phase 3 creates the booking-seat model. | This plan creates the `bookingseats` model + partial index in T-0301 so search is correct from day one; T-0503 only adds Booking and repository logic. Confirm this sequencing. | Architect |
| G-04 | `SYSTEM_DESIGN.md` §3.1 declares `/verify/[token]` (path segment), while `BUSINESS_LOGIC.md` §8.2 and `SECURITY.md` §8 require `/verify#<token>` (fragment, so tokens never reach logs). | T-0703 follows the fragment design. Fix the page path in `SYSTEM_DESIGN.md`. | Frontend + Security |
| G-05 | `SRS.md` UC-12 allows refunds only for `CANCELLED` bookings, while `API_SPECIFICATION.md` §4.4 and `BUSINESS_LOGIC.md` §7 also allow `PAYMENT_EXCEPTION`. | T-0802 follows the broader API/BL rule. Reconcile UC-12. | Product |
| G-06 | `TESTING.md` I-22 says a forged amount leaves the payment "unchanged"; `BUSINESS_LOGIC.md` §11 says "mark exception". | T-0605 follows BL (exception + alert, no confirm). Reconcile the test expectation. | Backend + QA |
| G-07 | `SRS.md` §7 says `page.limit` 1–50, while `API_SPECIFICATION.md` §4.1 allows 1–100 for admin booking search. | T-0805 implements the API limit and documents the exception; align the validation rule. | Backend |
| G-08 | `PRD.md` FR-34 marks every booking on a cancelled trip refund-eligible, including unpaid `PENDING_PAYMENT` bookings that were never charged. | T-0803 sets eligibility only for charged bookings. Clarify the rule. | Product |
| G-09 | `PRD.md` Q3/D6 (30 vs 60-day horizon) and `SRS.md` UC-10 ("≤ 60 days") vs search "today+30" are ambiguous. | T-0401/T-0402 implement a 30-day search horizon and a configurable generation limit; final value needs D6. | Product |
| G-10 | No requirement covers account deletion/export, although `SECURITY.md` §9 mentions deletion requests; no audit event covers ticket reprint/verification. | Out of MVP scope here; record as a launch/privacy follow-up rather than adding tasks silently. | Product + Legal |
| G-11 | `IMPLEMENTATION_ROADMAP.md` says `D3` (refund fee policy) is needed by Phase 4, but refunds are implemented in Phase 5. | This plan needs D3 by Sprint 8 (EP-08), not Sprint 5. Flagged, not changed. | Product |
| G-12 | `M0` in the roadmap lists "auth pages", but auth pages are Phase 1/Sprint 2. | Sprint 1 demos the shell and health checks; auth pages land in Sprint 2. Either update M0 or accept the stretch. | Lead |
| G-13 | `FR-33` calls cancelling an unpaid booking a "no-op", while `BUSINESS_LOGIC.md` §3 transitions `PENDING_PAYMENT → CANCELLED` and releases seats. | T-0801 follows the state machine (CANCELLED, no refund) and treats "no-op" as "no financial effect". Clarify the wording. | Product |
| G-14 | The `BUSINESS_LOGIC.md` §3 state diagram omits `EXPIRED → PAYMENT_EXCEPTION`, but the transition table and scenario C6 require it for late success. | T-0605 implements the table (late success after expiry → exception), not the diagram. Fix the diagram. | Backend + Product |

### 15.3 Deliberately excluded from this backlog

These are out of MVP scope (`PRD.md` §5.2) and must not be added without an ADR:

- Segment-wise seat reuse, waitlists/RAC, unreserved class.
- Pre-checkout holds/timed carts (`ADR-020`).
- Automated/partial gateway refunds, counter POS/cash sales, agency/commission.
- Native apps, SMS, loyalty, dynamic pricing, real-time tracking, boarding marks.
- Multi-operator tenancy and multi-currency.

Feature-flagged jobs that appear in `SYSTEM_DESIGN.md` §7 but not in PRD/SRS (trip reminder email) are **not** in this backlog. Add them only with a requirement and an ADR entry.

---

## 16. Change control

- New scope requires a PRD/SRS update and an ADR where it changes architecture; then a new epic/task ID is added here before work starts.
- Task IDs are never reused. A cancelled task is marked `Cancelled` and kept for history.
- If a task's acceptance criteria change, update this document and the linked test in the same PR.
- Estimates may change at sprint planning; the epic totals and the roadmap must be reconciled in the same change.
- `SPRINT_PLAN.md` and `DEPENDENCY_MAP.md` reference these IDs; changing an ID requires updating both.
