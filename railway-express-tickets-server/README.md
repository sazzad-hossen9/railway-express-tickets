# Railway Express — Server

Express 5 + TypeScript API for the Railway Express intercity railway ticket platform.
This repository is the only place that owns the database, authentication, payments, background
jobs and the published API contract.

> **Status: structure only.** Every source file in this repository is an empty placeholder
> (0 bytes). There is no `package.json`, no tooling configuration and no application code.
> Nothing here builds or runs yet. The configuration pass adds `package.json`, TypeScript,
> ESLint/Prettier, Vitest, Docker Compose for the local MongoDB replica set, and the env schema.

## Repository relationships

| Repository | Responsibility |
| --- | --- |
| `railway-express-tickets` | Planning and architecture authority: `docs/` and `AGENTS.md` |
| `railway-express-tickets-server` | This repository — API, auth, data, jobs, contract source |
| `railway-express-tickets-client` | Next.js UI that consumes the versioned contract |

Before changing anything, read `../railway-express-tickets/AGENTS.md`, then the documents it
lists (PRD, SRS, system design, database design, API specification, business logic, security,
testing).

## Folder map

| Path | Purpose |
| --- | --- |
| `src/index.ts` | Process entry: listen and graceful shutdown |
| `src/app.ts` | Testable Express app factory and middleware mount order |
| `src/config/` | Zod-validated environment configuration |
| `src/db/` | Domain Mongoose connection and native MongoClient for the auth adapter |
| `src/auth/` | The single Better Auth instance, handler mount, session helpers, auth emails |
| `src/http/middleware/` | Request ID, logging, security headers, CORS, CSRF, rate limit, idempotency, validation, 404, errors |
| `src/http/routes/` | Operational routes (`/health/live`, `/health/ready`, `/version`) |
| `src/modules/` | Domain modules, each with routes, controller, service, repository, model and mapper |
| `src/jobs/` | In-process jobs guarded by a Mongo lease |
| `src/infra/` | External adapters: SSLCommerz, Resend mailer, logger, lease, clock, ticket signer |
| `src/shared/` | Typed errors, async handler, shared result types |
| `contracts/` | Server-owned Zod contract source published as a versioned private package |
| `migrations/` | Versioned index and schema migrations (including Better Auth indexes) |
| `tests/` | Unit, integration (real Mongo replica set) and contract tests |

## Modules

| Module | Responsibility |
| --- | --- |
| `catalog` | Stations, routes, trains, coaches |
| `inventory` | Seats and schedules |
| `booking` | Trips, seat maps, availability, and reservations |
| `payment` | Payment gateway, IPN, payment verification, and refunds |
| `ticket` | Ticket generation, signing, PDF, and verification |
| `admin` | Administrative operations |
| `audit` | Append-only administrative audit logs |
| `me` | Current authenticated user information |

Each module follows the documented layering: `routes → controller → service → repository → model`,
with a `mapper` for DTOs. Controllers do not touch Mongo; services do not read cookies; only
repositories touch models.

> **Module responsibilities awaiting formal documentation reconciliation.** This mapping
> reflects the approved repository structure. `docs/SYSTEM_DESIGN.md` §4.1 still carries an older
> one-line split (seats/schedules under `catalog`, trips/seat-map/availability under `inventory`).
> No documentation was modified during this task; the discrepancy is recorded here for a later,
> separate reconciliation.

## Non-negotiable invariants

- No seat can be sold twice. The guarantee is the partial unique index on
  `bookingseats {tripId, seatId} where active:true`, backed by a transaction.
- Money is integer poisha; the server computes every amount and never accepts one from a client.
- Payment confirmation happens only after server-side SSLCommerz `val_id` validation.
- Every state transition is conditional and idempotent; state never moves backwards.
- Ownership failures return 404, not 403.
- The client never receives `DATABASE_URL` or `BETTER_AUTH_SECRET`.

## Mount order (target)

`requestId → pino → helmet → CORS → /api/auth/* (raw body) → body parser → rate limit →
auth → CSRF → idempotency → validation → controller → error handler`.

The Better Auth handler must be mounted before `express.json()`; a parsed body breaks it.

## Deferred to later passes

- `package.json`, `tsconfig.json`, `tsconfig.build.json`, ESLint/Prettier, Vitest, `.nvmrc`,
  `docker-compose.yml` and `docker/` — configuration pass.
- `src/db/mongoose.ts`, `src/db/mongo-client.ts` and `src/auth/*` — data and authentication phases.
- `contracts/package.json`, OpenAPI generation and the publish pipeline — contract task.
- CI pipelines and preview environments.

## Placeholder convention

Empty directories contain a 0-byte `.gitkeep`. All `.ts` files are intentionally empty; they
reserve the path and are implemented phase by phase.
