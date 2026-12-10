# AGENTS.md — Railway Express

Persistent instructions for every AI agent or engineer working in this repository.

**Current state:** planning only. This repository contains `docs/` and this file and is the architecture/documentation authority. The applications live in two independent repositories — `railway-express-tickets-client` and `railway-express-tickets-server` — and do not exist yet. Do **not** scaffold applications, install dependencies or write feature code until the lead approves the plan and the reconciliation decisions (see `docs/IMPLEMENTATION_ROADMAP.md` Phase 0 and `docs/DECISIONS.md` `OD-1`–`OD-7`).

---

## 1. What this project is

An online intercity railway ticket platform.

- **Client:** Next.js 16 (App Router) + Better Auth React client — `railway-express-tickets-client`
- **Server:** Express 5 + TypeScript + Better Auth server — `railway-express-tickets-server`
- **DB:** MongoDB 7 replica set + Mongoose (domain) and Better Auth's native Mongo adapter (auth), server-side only
- **Auth:** Better Auth 1.7 (single instance hosted in the Express API at `/api/auth/*`)
- **Payments:** SSLCommerz V4 hosted checkout (BDT only)
- **Email:** Resend, server-side only
- **Contracts:** Zod schemas owned by the server, distributed to the client as a versioned artefact (OD-1)
- **Repositories:** two independent projects, no monorepo, no npm workspaces

## 2. Read before you code

Read in this order, always:

0. `docs/ARCHITECTURE_RECONCILIATION.md` — repository topology, auth placement, session sharing and the conflict register.
1. `docs/PRD.md` — scope and non-goals. If a request is out of scope, say so.
2. `docs/SRS.md` — behaviour, validation, error catalogue.
3. `docs/SYSTEM_DESIGN.md` — architecture, module boundaries, flows.
4. `docs/DATABASE_DESIGN.md` — collections, indexes, transactions.
5. `docs/API_SPECIFICATION.md` — wire contract.
6. `docs/BUSINESS_LOGIC.md` — state machines, fares, payment, tickets.
7. `docs/SECURITY.md` — threat model and controls.
8. `docs/TESTING.md` — what "done" means.
9. `docs/DECISIONS.md` — ADRs and open decisions.

Do not invent requirements. If something is missing, label it as an **assumption** in your change and ask the lead; do not silently widen scope.

For any Next.js work, read the bundled docs first: `node_modules/next/dist/docs/` (Next 16 has breaking changes; `middleware.ts` is now `proxy.ts`).

## 3. Invariants — never violate

1. **No seat can be sold twice.** The guarantee is the partial unique index `bookingseats {tripId,seatId} where active:true`, backed by a transaction. Never replace it with a counter, cache, UI check or "check then insert".
2. **Money is integer poisha.** No floats, no `Decimal128`, no formatted amounts in storage. Gateway amounts are `(poisha/100).toFixed(2)`.
3. **The server computes prices.** Never accept an amount from the client.
4. **Payments confirm only after server-side validation** with SSLCommerz (`val_id`) plus exact `tranId`, amount, currency and `store_id`. Redirect/IPN fields alone are attacker-controlled.
5. **Every payment/booking transition is idempotent** and guarded on the current status. Duplicate IPNs are normal.
6. **State cannot move backwards** (`EXPIRED`/`CANCELLED` never become `CONFIRMED`).
7. **Ownership failures return 404**, not 403, for bookings and tickets.
8. **Roles are assigned server-side only.** Never accept a role from sign-up or profile input; admin plugin grants are the only way a role changes.
9. **`proxy.ts` is not authorization.** Check the session in every page and the role in every API route.
10. **Never log PII, tokens, card data or secrets.** Request IDs only.

If a task seems to require breaking an invariant, stop and ask.

## 4. Architecture rules

- Browser calls the API directly (`credentials: include`); server components forward the cookie. There is no privileged header that bypasses auth.
- API layering: route → controller (HTTP) → service (rules, transactions) → repository (Mongoose) → model. Controllers never touch Mongo; services never read cookies; only repositories touch models.
- The client never connects to MongoDB and never receives `DATABASE_URL` or `BETTER_AUTH_SECRET`. All data and all session verification go through the REST API.
- One Better Auth server instance, in the Express API (`toNodeHandler`, mounted at `/api/auth/*` **before** the JSON body parser, with CORS applied before it). The client uses `createAuthClient` only. Do not add a second auth server, JWT issuance or local cookie verification in Next.
- Session checks in Next call the API (`/api/v1/me`) with the forwarded cookie; failures fail closed. `proxy.ts` only does optimistic cookie-presence redirects.
- Contracts are owned by the server (`contracts/`) and consumed by the client through the versioned distribution mechanism chosen in `OD-1`; never duplicate a request/response type by hand.
- New collection or index → update `docs/DATABASE_DESIGN.md` and add a migration script. No `autoIndex` in production.
- No new infrastructure (Redis, queues, microservices, vector DBs) without an ADR. Jobs run in-process with a Mongo lease.

## 5. Coding conventions

- TypeScript `strict`, ESM, Node 22+.
- Zod at every boundary (body, query, params); unknown keys stripped.
- Errors: throw typed `AppError` with a code from the shared enum; the error middleware maps it. No `res.status(500).json(err)` in controllers.
- Responses: DTO mappers only. Never `res.json(doc)`.
- Dates: UTC `Date` in storage, ISO instants on the wire, `Asia/Dhaka` for policy and display. Never parse `YYYY-MM-DD` with `new Date()`.
- IDs: 24-hex ObjectId strings; validate before querying.
- Comments explain *why*, not *what*. No commented-out code.
- Prefer small functions and explicit state machines over nested conditionals.

## 6. Verify before handing off

After scaffold (Phase 0), run the loop **in each repository that changed**:

```bash
# server
cd railway-express-tickets-server
npm run lint && npm run typecheck && npm run test && npm run build

# client
cd railway-express-tickets-client
npm run lint && npm run typecheck && npm run test && npm run build
```

There is no root workspace command. A cross-repository change is not done until both affected pipelines are green.

Requirements for every change:

- Tests added/updated; concurrency-sensitive changes prove the invariant against a real Mongo replica set.
- Contract + OpenAPI updated if a request/response changed; the client pins the new contract version when it consumes the change.
- Docs updated when behaviour or decisions change (PRD/SRS/API/BL/DB/ADR).
- No secrets in the diff; `.env.example` updated for new variables in the affected repository.
- Audit event emitted for every mutation.

## 7. Security checklist for every PR

- Is the route authenticated and role-checked? (IDOR matrix updated)
- Is input validated and output mapped (no internal fields leaked)?
- Is the state change conditional and idempotent?
- Are errors generic (no stack traces, no gateway/Mongo internals)?
- Does CSRF/Origin validation apply to this mutating route?
- Are rate limits in place for expensive/abusable endpoints?
- Are logs free of PII/tokens?
- Does the change touch payment, auth, refunds or seat allocation? If yes, request an explicit review and an adversarial test.

## 8. Key technical traps (verified, do not "fix" from memory)

| Trap | Reality |
| --- | --- |
| Next.js middleware | Next 16 calls it `proxy.ts` (`export function proxy`), and it must not be the auth layer. |
| Better Auth placement | The **only** instance runs in the Express API. Next must not import the server auth instance, the Mongo adapter or `BETTER_AUTH_SECRET`. |
| Better Auth + Express | Mount `toNodeHandler(auth)` at `/api/auth/*` **before** `express.json()` and after CORS; a body parser in front breaks auth. Express 5 wildcard syntax differs from Express 4. |
| Better Auth + Mongoose | The Mongo adapter accepts a native `Db`/`MongoClient`, **not** Mongoose models. Transactions require `client` + a replica set. Never mix auth writes and domain writes in one transaction. |
| Better Auth plugins | `nextCookies()` is Next-specific and must not be enabled in the API. `admin()` owns roles; `twoFactor()` is the MFA option. |
| Better Auth cross-origin | Use `crossSubDomainCookies` with a shared parent domain, `trustedOrigins`, exact CORS, and Origin checks. The API's own routes are not CSRF-protected automatically. |
| Next session checks | Next cannot verify the cookie locally. Call `/api/v1/me` with the forwarded cookie and fail closed on error/timeout. |
| Contract drift | The client and server are separate repos. A schema change is not complete until the contract artefact is published or the OpenAPI diff is consumed; never copy types by hand. |
| Mongo TTL | The TTL monitor runs roughly every 60 s. It is used only for idempotency keys and audit retention — never for booking availability or payment windows. |
| Mongo transactions | Require a replica set. No HTTP calls inside a transaction. Retry `TransientTransactionError` once. |
| SSLCommerz `tran_id` | Max 30 chars, unique; ours is `RX-{bookingId}-{attempt}` truncated. |
| SSLCommerz amount | 10.00–500,000.00 BDT, 2 decimals. Fares below 10 BDT are invalid. |
| SSLCommerz signature | Documented check is MD5 over sorted `verify_key` fields + MD5(store password). Weak — always pair with `val_id` validation. |
| SSLCommerz callbacks | It POSTs to `success_url`/`fail_url`/`cancel_url` and to `ipn_url`; treat all as untrusted input. |
| Gateway tolerance | The PHP sample allows a 1-BDT difference; do not copy it. Compare exactly in poisha. |
| Ticket QR | Token goes in the URL **fragment** so it never reaches logs/Referer. |

## 9. Scope guardrails

Out of scope for v1: pre-checkout seat holds/timed carts, segment-wise sales, waitlists/RAC, unreserved class, multi-operator, counter POS/cash sales, automated refunds, SMS, mobile apps, dynamic pricing, loyalty, real-time tracking, boarding marks.

When asked for one of these, point to `docs/PRD.md §5.2` and require an ADR before implementing.

## 10. Decisions to check before starting a phase

Closed (do not reopen without an ADR): `D2`/`D4` (TOTP for admin), `D5` (parent domain), `OD-1` (private contract package), `OD-3` (auth index migration), `OD-5` (preview bearer mode), `OD-7` (+1.0 pd, 49.0 pd total).

| Still open | Phase |
| --- | --- |
| User-ID representation (`OD-2`, confirm at install), rate-limit store (`G-01`) | 0 |
| Resend sender domain (`D1`) | 1 |
| Trip horizon 30 vs 60 days (`D6`) | 2 |
| Refund fee policy (`D3`) | 4 |
| Retention/legal review of ID numbers (`D7`) | 6 |

If an open decision blocks your task, ask; do not pick silently.

## 11. Working agreement

- Plan first: list files to touch and the invariant/test that proves the change.
- Keep changes reviewable; one concern per PR.
- Never rewrite user-authored code or docs without reading them.
- Do not weaken tests, disable checks or add `any` to make CI pass.
- When a doc and code disagree, stop and reconcile both in the same PR.
