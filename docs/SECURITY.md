# Security Design — Railway Express

**Status:** Draft for approval · **Version:** 1.0 · **Date:** 2026-12-08
**Target:** OWASP ASVS L2 for authentication, booking and payment paths · **PCI:** SAQ A (hosted checkout, no card data)

---

## 1. Security objectives

| ID | Objective | Primary control |
| --- | --- | --- |
| S1 | No seat is sold twice | Partial unique index + transaction |
| S2 | No one pays a price the server did not set | Server-side fare computation, exact amount validation |
| S3 | A booking is confirmed only by a verified gateway transaction | Server-to-server validation, never redirect params |
| S4 | Only the owner sees a booking | Object-level authorization on every lookup |
| S5 | Tickets cannot be forged or altered | Ed25519 signature over canonical payload |
| S6 | Staff/admin actions are attributable and reversible-by-audit | RBAC + immutable audit log |
| S7 | Credentials, keys and PII never leak through logs or the client | Secret management, redaction, minimal responses |
| S8 | Abuse cannot exhaust inventory or the wallet | Rate limits, per-user quotas, monitoring |

## 2. Threat model (STRIDE, abbreviated)

| # | Threat | Vector | Impact | Mitigation |
| --- | --- | --- | --- | --- |
| T1 | Double booking | Concurrent booking requests | Revenue loss, disputes | Partial unique `(tripId,seatId)` on active booking seats; transaction |
| T2 | Price tampering | Client sends amount/fare | Underpayment | Amounts never accepted from client; recompute; compare `expectedTotalPoisha` |
| T3 | Forged payment callback | Attacker POSTs fake success to `success_url`/IPN | Free tickets | Validate `val_id` server-side; verify signature; exact amount/currency/tranId; idempotent confirm |
| T4 | Replay / duplicate IPN | Re-sent valid payload | Double tickets/emails | Conditional state transition; unique `tranId`/`valId`; ticket unique per booking |
| T5 | Refund abuse | Admin action or repeated refund API | Financial loss | Idempotent `refundTransId`, amount cap, audit, dual control for large refunds (recommended) |
| T6 | IDOR / PNR enumeration | Guess booking IDs/PNRs | PII exposure | Ownership checks return `404`; PNR is high-entropy; rate limits; no sequential IDs in URLs |
| T7 | Ticket forgery | Edited QR/PDF | Free travel | Ed25519 signature verified server-side; status checked live |
| T8 | Session theft | XSS, shared devices | Account takeover | HttpOnly/Secure/SameSite cookies, CSP, short session lifetime options, session revocation |
| T9 | CSRF on API | Cross-site form POST | Unauthorized booking/cancel | Origin allowlist + Fetch Metadata checks on all state-changing routes; SameSite=Lax |
| T10 | Credential stuffing | Leaked password lists | Account takeover | Better Auth rate limits, breach-password check, optional 2FA, email verification |
| T11 | Admin takeover | Phished staff | Mass refunds/data loss | MFA required for admin/staff, separate role, audit, no self-service role change |
| T12 | NoSQL injection | Crafted query params | Data leak/bypass | Zod validation, typed ObjectIds, no `$where`, no raw query passthrough |
| T13 | Reservation flooding | Scripted booking creation | Inventory denial-of-service | Max 2 unpaid bookings and 10 seats per user, 5 bookings/min, expiry after 10 min |
| T14 | Log/PII leakage | Debug logs, error traces | Privacy breach | Structured allowlist logging, redaction, generic 500s, no bodies logged |
| T15 | Supply chain | Malicious dependency | Full compromise | Lockfile, `npm ci`, audit in CI, minimal deps, Dependabot/Renovate |
| T16 | Gateway outage / SSRF | Malicious callback data used in outbound calls | Data exfiltration | Fixed gateway host, no user-supplied URLs, timeouts, response size caps |

## 3. Authentication (Better Auth 1.7)

### 3.1 Configuration

- **One instance, in the Express API** (ADR-024): `@better-auth/mongo-adapter` on a native `MongoClient`, mounted with `toNodeHandler` at `/api/auth/*` before the JSON body parser. Next has no auth server, no adapter and no `BETTER_AUTH_SECRET`.
- `BETTER_AUTH_URL` is the API origin (`https://api.<domain>`); the React client uses the same base URL.
- Plugins: `admin()` (roles, banning, session revocation), `twoFactor()` (TOTP for admin; recommended for staff), and `bearer()` **only** when `PREVIEW_AUTH_MODE=bearer` in a preview environment. `nextCookies()` is Next-specific and must not be enabled.
- Roles: the admin plugin owns `user.role`; register custom roles (`passenger|counter_staff|admin`) through its access-control config with `defaultRole: "passenger"`. `phoneNumber` (optional) is an `additionalField`. Sign-up payloads never set a role.
- Email + password enabled; Google OAuth optional. Email verification required for password reset, recommended for sign-in; **not** required to book in v1 (assumption A11).
- Password policy: minimum 10 characters, checked against a breached-password list at sign-up; Better Auth's default hashing (scrypt) — confirm the algorithm in the installed version and pin it in tests.
- Sessions: DB-backed, `expiresIn` 7 days, `updateAge` 1 day, `freshAge` 1 day. Admin sessions are not extended on read (shorter practical lifetime).
- `advanced.crossSubDomainCookies: { enabled: true, domain: "<parent-domain>" }` so `app.` and `api.` share the session. Disabled in local development (host-only `localhost`).
- `trustedOrigins` contains only `https://app.<domain>` (plus localhost in dev). No wildcards in production.
- CORS runs before the auth mount, so browser calls to `/api/auth/*` (including `admin/*`) are covered by the same exact allowlist.

### 3.2 Staff and admin accounts

- No public sign-up for `counter_staff`/`admin`. Accounts are created by an admin via `auth.api.createUser` or a seed script.
- Role changes go through the admin plugin and are audited (`auth.role.change`); an admin cannot change their own role.
- MFA (TOTP) is mandatory for `admin` and strongly recommended for `counter_staff`. If the `twoFactor` plugin is not adopted in v1, admin accounts are protected by a separate allowlist + IP restriction (documented decision required before launch).
- Admin sessions can be revoked per user; banning a user revokes sessions immediately.

### 3.3 Account protection

- Rate limits: Better Auth defaults (3 sign-in attempts / 10 s per identifier/IP), backed by database storage in production.
- Generic error messages on sign-in/sign-up/reset (no account enumeration).
- Password reset tokens single-use, 1 hour TTL, invalidate sessions on reset.
- Email verification and reset links are opaque, single-use tokens.

## 4. Authorization

Roles: `passenger`, `counter_staff`, `admin`. One role per user, stored server-side.

| Resource | Passenger | Staff | Admin |
| --- | --- | --- | --- |
| Own booking (read/cancel/ticket) | ✅ | ✅ (read/ticket any PNR) | ✅ |
| Other passenger's booking | ❌ `404` | ✅ read-only | ✅ |
| Booking / payment | ✅ own | ❌ (no counter sales in v1) | ❌ |
| Ticket verification | ✅ public | ✅ | ✅ |
| Catalogue read | ✅ | ✅ | ✅ |
| Catalogue write (stations, routes, schedules, fares, coach classes) | ❌ | ❌ | ✅ |
| Trains (create/read/update/soft-disable) | ❌ | ✅ own only; others `404` | ✅ all |
| Refunds | ❌ | ❌ | ✅ (audited) |
| Audit logs | ❌ | ❌ | ✅ |

Enforcement:
1. API middleware validates the session and attaches `req.auth`.
2. `requireRole(...)` guards routes; ownership runs in the service layer after loading the resource. For trains, the service also filters `counter_staff` list queries to `createdBy = req.auth.userId` and answers `404` for a foreign train. Creator fields are written from the session, never from the body.
3. The web UI calls the same API; every page also checks the session server-side. Next.js 16 `proxy.ts` is used only for optimistic redirects — never as the authorization gate.
4. Tests include an IDOR matrix (every endpoint × every role × foreign resource) in CI.

## 5. Session verification across web and API

- The Express API is the auth issuer (`/api/auth/*`) and sets the cookie on the parent domain.
- The API verifies every request with the same in-process instance (`auth.api.getSession({ headers })`) and attaches `{ userId, role, sessionId }`. It does not trust any header for identity.
- Next never verifies the cookie locally. Server components call an API endpoint (`/api/v1/me`) with the forwarded cookie; `proxy.ts` only checks cookie presence for optimistic redirects. A failed or timed-out API call fails closed (guest/error), never "assume authenticated".
- The client never receives `BETTER_AUTH_SECRET` or `DATABASE_URL`; there is no second auth instance to drift.
- Tests: the server asserts Set-Cookie attributes (Domain, HttpOnly, Secure, SameSite, prefix) and that the cookie yields the same `userId`/`role`; the client Playwright suite signs in from the web origin against a localhost staging pair and exercises a protected page. The production parent-domain cookie is verified by the `T-1101` go-live gate.
- Preview deployments on unrelated hosts use the official `bearer()` plugin in a preview-only mode (`PREVIEW_AUTH_MODE=bearer`), which a boot assertion refuses in production. Do **not** disable `SameSite` or CSRF checks, and do not treat preview auth as proof of the production cookie flow.
- Session revocation (logout, ban, password reset) takes effect on the next request because sessions are DB-backed.

## 6. CSRF and CORS

- Cookies: `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, parent `Domain`; `__Secure-` name prefix recommended (`__Host-` is incompatible with a parent domain). Local development uses a host-only `localhost` cookie without `Secure`.
- CSRF model: validate `Origin` against `trustedOrigins` **and** `Sec-Fetch-Site` on every state-changing request; SameSite=Lax is defense in depth, not the only control. `app.` → `api.` is same-site, so SameSite does not stop CSRF here.
- Better Auth protects `/api/auth/*` with its own trusted-origin check. **Application routes are not covered automatically** — the API middleware must perform the trusted-origin check (e.g. `(await auth.$context).isTrustedOrigin(origin)`) and reject missing/invalid origins on `POST/PATCH/PUT/DELETE`.
- Mount order: CORS → `/api/auth/*` handler → body parser → `/api/v1` auth/CSRF. Do not parse the body before the auth handler, and do not wrap auth routes in the API idempotency/validation middleware.
- CORS: explicit allowlist (`https://app.<domain>`), `credentials: true`, methods `GET,POST,PATCH,DELETE,OPTIONS`, allowed headers `Content-Type, Idempotency-Key, X-Request-Id`, exposed headers `X-Request-Id, X-RateLimit-*, Retry-After`, `Vary: Origin`, `maxAge: 600`. No wildcard, no reflected origin. The allowlist covers `/api/auth/*` too.
- Gateway callbacks are exempt from CSRF (no cookie), but are authenticated by signature + validation API.

## 7. Payment security (SSLCommerz)

| Control | Implementation |
| --- | --- |
| No card data | Hosted checkout only; the platform never renders or receives PAN/CVV. SAQ A scope. |
| Credential isolation | `store_passwd` only in API env/secret store; never in the browser or logs |
| Server-initiated sessions | Amount, currency and `tran_id` built server-side; the browser only follows `GatewayPageURL` |
| Callback authenticity | MD5 `verify_sign` check (fail closed) **and** mandatory `val_id` validation call |
| Exact reconciliation | Compare `tran_id`, amount in poisha, currency `BDT`, `store_id`; reject the PHP example's 1-BDT tolerance |
| Replay/duplicates | Conditional transitions, unique `tranId`/`valId`, one ticket per booking |
| Late/duplicate capture | `PAYMENT_EXCEPTION` + refund task; never auto-confirm after expiry |
| Risk signals | `risk_level == 1` → hold for manual review; do not fulfil automatically |
| Refunds | Unique `refundTransId`, amount ≤ captured, admin role, audit, optional second approver above a threshold |
| IP allowlist | Gateway IPs allowed at the edge/WAF for callback paths; validation API remains the source of truth |
| Network | TLS 1.2+, 10 s timeout, response size cap, fixed hosts (no SSRF) |
| Secrets | Rotated on a schedule and after staff turnover; separate sandbox/production stores |

## 8. Ticket security

- Ed25519 signature over canonical JSON (`v`, `kid`, `ticketId`, `bookingId`, `pnr`, `tripId`, `seatIds`, `issuedAt`).
- Private key lives only in the API runtime (secret manager/KMS); public key is safe to publish and is bundled with any offline verifier.
- QR uses a URL fragment (`#token`) so tokens are not sent to servers in logs or Referer headers.
- Verification always checks signature **and** current booking status; a valid signature on a cancelled booking reports `CANCELLED`, not `VALID`.
- Key rotation: every payload carries `kid`; publish the new public key before signing with it and keep old public keys until their tickets expire.
- PDFs are generated per request and never cached publicly.

## 9. Data protection

| Data | Classification | Storage / handling |
| --- | --- | --- |
| Name, age, gender | PII | Encrypted at rest (Atlas), minimized in responses |
| Email, phone | PII | Normalized; masked in admin lists; never in logs |
| ID number | Sensitive PII | Optional; encrypted at rest; redacted after 2 years |
| Password hash | Secret | Better Auth `account` collection, scrypt |
| Session token | Secret | HttpOnly cookie only |
| Payment identifiers | Confidential | `tranId`, `valId`, `bankTranId` retained for reconciliation |
| Ticket signing key | Critical secret | KMS/secret manager, never in repo |
| Audit logs | Internal | Append-only, 2-year TTL, IP hashed |

Rules:
- TLS 1.2+ everywhere, HSTS with preload after launch.
- Atlas: dedicated project, least-privilege app user (readWrite on one DB, no admin), IP allowlist, encryption at rest, backup encryption.
- PII minimization after 2 years: drop `idNumber`, mask phone; retain financial records 7 years.
- No PII in URLs, analytics events, or third-party scripts.
- Data deletion requests: anonymize passenger data while retaining legally required financial records (documented exception).
- Cookie consent: only essential cookies in v1; no marketing trackers.

## 10. Application hardening

- Input: Zod schemas on every body/query/param; reject unknown keys; `ObjectId` validation; no `$`-prefixed keys accepted from clients; Mongo operators never built from user input.
- Output: explicit DTO mappers; `internalNotes`, `rawCallback`, keys and other users' data never serialized.
- Headers (web + API): `Strict-Transport-Security`, `Content-Security-Policy` (no `unsafe-inline` scripts; nonce-based), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `X-Frame-Options: DENY` / `frame-ancestors 'none'`.
- Body limits, JSON depth limits, and timeouts on every route.
- Error handling: typed `AppError` → safe client messages; unknown errors logged with `requestId` only.
- File handling: no user uploads in v1; PDF generation uses escaped literals only.
- Dependencies: `npm ci`, lockfile committed, `npm audit` (high+) in CI, Renovate, no postinstall scripts from untrusted packages.
- Secrets: `.env` never committed; CI uses secret stores; scanning (gitleaks) in pre-commit and CI.
- Backups: encrypted, access-controlled, restore tested; a leaked backup must not expose plaintext PII beyond Atlas encryption.

## 11. Logging and monitoring (security events)

Log with structured fields and **no PII**:

- Auth: sign-in success/failure (hashed identifier), lockout, role change, session revocation.
- Booking: create/confirm/cancel/expire with bookingId, PNR, actor, amount.
- Payment: initiate, callback received, signature failure, validation result, amount mismatch, exception.
- Admin: every mutation with before/after diff (redacted).
- Security: rate-limit hits, CSRF/origin rejections, invalid ticket attempts, 401/403 spikes.

Alerts:
- Any `verify_sign` failure or amount mismatch.
- Spike in `PAYMENT_EXCEPTION`.
- 403/401 rate anomaly, rate-limit saturation.
- Admin login from a new country/ASN.
- Multiple failed refunds or refunds above threshold.
- Certificate expiry, dependency critical advisory.

Retention: application logs 30 days hot / 90 days cold; audit 2 years; no card data ever.

## 12. Incident response

1. Detect (alerts) → 2. Triage (severity, scope) → 3. Contain (revoke sessions, rotate keys, disable endpoint/feature flag) → 4. Eradicate → 5. Recover → 6. Post-mortem within 5 working days.

Prepared actions:
- Revoke all sessions: `auth.api.revokeUserSessions` per user or global secret rotation.
- Rotate `BETTER_AUTH_SECRET` (invalidates sessions), gateway credentials, ticket signing key.
- Freeze bookings/payments via feature flag while preserving reads.
- Refund mass-cancellation path (`trip.cancel`) with audit.
- Notify affected users and the regulator if legally required; preserve logs.

## 13. Security acceptance checklist (launch)

- [ ] ASVS L2 review of auth, booking, payment endpoints.
- [ ] IDOR matrix and role tests green.
- [ ] CSRF/origin tests green on every mutating route.
- [ ] Auth cookie attributes verified (Domain, HttpOnly, Secure, SameSite, prefix) and the browser E2E from the web origin passes; the production parent-domain cookie gate (`T-1101`) is signed.
- [ ] Auth endpoints (`/api/auth/*`, including admin) are rate-limited and CORS-restricted.
- [ ] Client bundle and env contain no `BETTER_AUTH_SECRET`, DB URI or gateway credential.
- [ ] Gateway sandbox matrix: success, fail, cancel, duplicate IPN, late IPN, amount mismatch, bad signature.
- [ ] Ticket tamper tests (payload, signature, seat list) fail correctly.
- [ ] Rate limits verified under load.
- [ ] Secrets scanned; no `.env` in history.
- [ ] Headers/CSP verified (no inline script violations).
- [ ] Backups encrypted and restore-tested.
- [ ] Admin MFA/allowlist decision implemented.
- [ ] Dependency audit has no high/critical findings.
- [ ] Runbooks for session revocation, key rotation, payment exceptions.

## 14. Accepted risks (v1)

| Risk | Rationale | Revisit |
| --- | --- | --- |
| MD5 `verify_sign` is cryptographically weak | Documented by the gateway; always paired with server-side validation | If the gateway offers SHA-256 verification |
| Manual refunds | Lower automation risk, small operator team | Phase 2 |
| No boarding-mark state | Read-only verification avoids write races at gates | Phase 2 with staff app |
| Email not required to book | Conversion vs. contactability trade-off | After first month |
| Single region | Cost/complexity; RTO 1 h accepted | If availability target rises to 99.9% |
