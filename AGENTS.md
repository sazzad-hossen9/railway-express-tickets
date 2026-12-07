# AGENTS.md — Railway Express

Persistent instructions for every AI agent or engineer working in this repository.

**Current state:** planning only. This repo contains `docs/` and this file. Do **not** scaffold applications, install dependencies or write feature code until the lead approves the plan (see `docs/IMPLEMENTATION_ROADMAP.md` Phase 0).

---

## 1. What this project is

An online intercity railway ticket platform.

- **Web:** Next.js 16 (App Router) — `apps/web`
- **API:** Express 5 + TypeScript — `apps/api`
- **DB:** MongoDB 7 replica set + Mongoose (domain) and Better Auth's native Mongo adapter (auth)
- **Auth:** Better Auth 1.7 (mounted in the web app)
- **Payments:** SSLCommerz V4 hosted checkout (BDT only)
- **Contracts:** Zod schemas + inferred types in `packages/contracts`
- **Monorepo:** npm workspaces

## 2. Read before you code

Read in this order, always:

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
- Web never connects to MongoDB. All data goes through the REST API.
- Shared shapes live in `packages/contracts`; never duplicate a request/response type in an app.
- One Better Auth config: `packages/auth-config`. Changing auth options requires updating both consumers and the cookie contract test.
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

After scaffold (Phase 0), the loop is:

```bash
npm run lint
npm run typecheck
npm run test          # unit + integration
npm run build
```

Requirements for every change:

- Tests added/updated; concurrency-sensitive changes prove the invariant against a real Mongo replica set.
- Contract + OpenAPI updated if a request/response changed.
- Docs updated when behaviour or decisions change (PRD/SRS/API/BL/DB/ADR).
- No secrets in the diff; `.env.example` updated for new variables.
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
| Better Auth + Mongoose | The Mongo adapter accepts a native `Db`/`MongoClient`, **not** Mongoose models. Transactions require `client` + a replica set. |
| Better Auth cross-origin | Use `crossSubDomainCookies` with a shared parent domain, `trustedOrigins`, and Origin checks. The API's own routes are not CSRF-protected automatically. |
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

## 10. Open decisions to check before starting a phase

| Decision | Phase |
| --- | --- |
| Domain/cookie setup (D5) | 0 |
| Email provider (D1), admin MFA vs IP allowlist (D2/D4) | 1 |
| Trip horizon 30 vs 60 days (D6) | 2 |
| Refund fee policy (D3) | 4 |
| Retention/legal review of ID numbers (D7) | 6 |

If an open decision blocks your task, ask; do not pick silently.

## 11. Working agreement

- Plan first: list files to touch and the invariant/test that proves the change.
- Keep changes reviewable; one concern per PR.
- Never rewrite user-authored code or docs without reading them.
- Do not weaken tests, disable checks or add `any` to make CI pass.
- When a doc and code disagree, stop and reconcile both in the same PR.
