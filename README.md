# PaperTrail — Document Order Management & Tracking System

**Live demo** [papertrail-lovat-gamma.vercel.app](https://papertrail-lovat-gamma.vercel.app/)

The commits are a retrospective walkthrough. The first GitHub upload contained the working app in one commit. I later split that snapshot and grouped pending changes by feature so reviewers can follow the code from workspace setup to deployment and order intake.

PaperTrail is a full-stack document order management and tracking system built as a TypeScript monorepo:

- **`client/`**: Vite 7 + React 19 + React Router 7 + Tailwind CSS v4 (operations portal + public `/request` and `/tracking` pages + light/pure-black dark mode)
- **`server/`**: Node.js + Express 5 + Zod + Prisma 6 + Neon Serverless PostgreSQL + OpenAPI/Swagger (`/api/docs`)
- **`packages/shared/`**: Single shared REST API contract (`API_ROUTES`, Zod request schemas, error/health envelopes, enums, DTO types, centralized `DEFAULT_REFERENCE_DATE`)

---

## 1. Run the App & Tests (3 Commands After Cloning)

**Prerequisites:** Node.js `>= 22`, Corepack (`corepack enable pnpm`), and a free [Neon](https://console.neon.tech/) PostgreSQL 17 project. Copy `.env.example` to `.env` at the repo root and set `DATABASE_URL` (pooled `-pooler` URL) and `DIRECT_URL` (direct unpooled URL).

```bash
pnpm install
pnpm db:setup
pnpm dev
```

- `pnpm db:setup` builds `@papertrail/shared`, generates Prisma Client, applies migrations via `DIRECT_URL`, and runs the idempotent seed (`3` service targets, `12` orders, `12` `ORDER_CREATED` events).
- For a larger demo, `pnpm db:seed:extra` adds 12 examples to a fresh standard seed. Run the browser suite against the original 12 orders first.
- `pnpm dev` starts the Express REST API at `http://localhost:3001/api` (Swagger UI at `http://localhost:3001/api/docs`) and the Vite + React SPA at `http://localhost:3000` (customer tracking at `http://localhost:3000/tracking`).

**Run tests & checks:**

```bash
pnpm test          # 10 Jest + Supertest suites (71 tests)
pnpm test:e2e      # Playwright E2E suite (requires built app + live DB)
pnpm build         # Production build for shared, server, and client
pnpm typecheck     # TypeScript check across all workspace packages
pnpm lint          # ESLint
```

_(Note: on macOS 13 arm64, pass `PLAYWRIGHT_EXECUTABLE_PATH="/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"` because Playwright's latest bundled Chromium targets macOS 14+.)_

---

## 2. Choices Made Where Rules or Data Were Unclear

| Area                                          | Decision                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PT-1003` email (`"Mei.Tanaka@Example.com "`) | Trimmed and lowercased to `mei.tanaka@example.com`; original value kept in `ORDER_CREATED` event metadata (`emailNormalizedFrom`).                                                                                                                                                                                                                         |
| `PT-1007` & `PT-1008` (identical details)     | Preserved as two distinct orders rather than deduplicating, since each has its own unique reference.                                                                                                                                                                                                                                                       |
| `PT-1009` (`ON_HOLD`, `holdReason: null`)     | Preserved with `holdReason: null` rather than inventing a reason; flagged as `MISSING_HOLD_REASON` in audit metadata and surfaced in the operations UI.                                                                                                                                                                                                    |
| Customer names                                | Preserved verbatim without recasing or rewriting.                                                                                                                                                                                                                                                                                                          |
| SLA clock while `ON_HOLD`                     | Continues counting (does not pause) so aging commitments remain visible; actionability is handled separately by excluding `ON_HOLD` orders from Today's Focus.                                                                                                                                                                                             |
| `neededBy` vs SLA due date                    | SLA due date is strictly `receivedOn + targetWorkingDays` (Mon–Fri, Day 1 = first working day after receipt, public holidays ignored, reference date `2027-01-11`). `neededBy` is displayed separately (`Tight` / `Earlier than SLA` when earlier than SLA due date) and can move an order up in Today's Focus within its urgency and actionability group. |
| Customer `/tracking` privacy                  | Returns an explicit allowlist DTO only (never `id`, `customerName`, `email`, `actorName`, `holdReason`, `heldFrom`, priority scores, or audit metadata) and identical generic `404` responses for wrong reference or wrong email.                                                                                                                          |
| Authentication & RBAC                         | Omitted because the assessment did not require login and explicitly specified a typed `actorName` for workflow transitions.                                                                                                                                                                                                                                |
| Reference repositories                        | Excluded `openship` (GNU AGPLv3) and `Shipment-Tracker` (no license file); borrowed only conventions from MIT repos (`clean-nest-prisma-pg`, `next-shadcn-dashboard-starter`, `trace-ui`).                                                                                                                                                                 |

---

## 3. Part 2: Today's Focus Prioritisation

The dashboard calls `GET /api/orders/priorities?limit=10`. It excludes delivered and on-hold orders. A separate summary shows how many holds are late and which lack a reason.

1. Show late orders first, then at-risk orders, then normal orders.
2. Within each tier, show work the team can advance before submitted orders waiting on an external authority.
3. Use the earlier of the SLA date and the customer’s requested date. Break ties by requested date (present dates first), stage readiness, receipt date and reference.

These rules let an operations lead check why two orders appear in a particular order.

**One case where it would pick badly:** A `LATE` `SUBMITTED` police certificate already waiting on a government authority would outrank an `AT_RISK` `RECEIVED` fingerprinting order. Spending one of her 10 morning slots on an order she cannot move today wastes capacity and lets an immediately completable order slip late.

**What I would ask her before building more:** _"Besides SLA urgency, what tells you an order can actually move today — such as whether it is waiting on an external authority, missing internal capacity, or how long each stage typically takes?"_

---

## 4. Architecture & REST API

```mermaid
flowchart LR
  Ops["Operations User"] --> Client["Vite + React SPA (client)"]
  Cust["Customer"] --> Client
  Client -->|"REST /api/* (JSON)"| Server["Express 5 API (server)"]
  Shared["@papertrail/shared (REST contract)"] -.-> Client
  Shared -.-> Server
  Server -->|"Pooled DATABASE_URL"| Neon["Neon Serverless PostgreSQL"]
  CLI["Prisma Migrations"] -->|"Direct DIRECT_URL"| Neon
```

- **Shared REST contract (`packages/shared/src/api.ts`):** One source of truth for `API_ROUTES`, Zod request schemas, `ApiErrorResponse`, `HealthResponse`, and inferred DTO types used by both `server/` and `client/`.
- **Database (`server/prisma/schema.prisma`):** `service_targets` (`POLICE_CERT = 10`, `APOSTILLE = 7`, `FINGERPRINT = 3`), `orders` (with SQL `CHECK` constraints for normalized email, date ordering, and `held_from` consistency), and append-only `order_events` (`ON DELETE RESTRICT`).
- **Concurrency & transactions:** State changes run inside `prisma.$transaction(...)` with an atomic conditional `updateMany({ where: { id, stage, heldFrom, updatedAt } })` and monotonic `updatedAt` bump, returning `409 Conflict` on simultaneous updates so an order can never silently advance twice.

| Method | Endpoint                          | Purpose                                                                                  |
| ------ | --------------------------------- | ---------------------------------------------------------------------------------------- |
| `GET`  | `/api/health`                     | API + PostgreSQL health and `referenceDate`                                              |
| `GET`  | `/api/orders/summary`             | Live KPI counts                                                                          |
| `GET`  | `/api/orders/priorities?limit=10` | Deterministic Today's Focus queue                                                        |
| `GET`  | `/api/orders`                     | List with `stage`, `late`, `atRisk`, `search`, `sortBy`, `sortOrder`, `page`, `pageSize` |
| `POST` | `/api/orders`                     | Create an order and its first audit event in one transaction                             |
| `GET`  | `/api/orders/:id`                 | Order detail, SLA, `allowedActions`, `history`, `timeline`                               |
| `POST` | `/api/orders/:id/advance`         | Advance one stage (`{ actorName, expectedStage?, expectedUpdatedAt? }`)                  |
| `POST` | `/api/orders/:id/hold`            | Put on hold (`{ actorName, reason, expectedStage?, expectedUpdatedAt? }`)                |
| `POST` | `/api/orders/:id/resume`          | Resume to `heldFrom` (`{ actorName, expectedStage?, expectedUpdatedAt? }`)               |
| `GET`  | `/api/orders/:id/history`         | Append-only audit events                                                                 |
| `POST` | `/api/tracking/lookup`            | Public `{ reference, email }` → customer-safe DTO                                        |
| `POST` | `/api/tracking/requests`          | Submit a customer request and return a receipt with a tracking reference                 |

Interactive OpenAPI docs live at `http://localhost:3001/api/docs` (spec JSON at `/api/docs.json`).

---

## 5. New Tool, How I Learned It & One Thing That Confused Me

- **New tool:** **Neon Serverless PostgreSQL with Prisma 6** (`prisma.config.ts` + pooled vs direct connection URLs) and **Tailwind CSS v4** (`@custom-variant dark`).
- **How I learned it:** Read the Neon/Prisma connection docs, inspected `clean-nest-prisma-pg` for Prisma config patterns, tested `prisma migrate status`, `db:seed`, and live API queries directly against Neon, and verified Tailwind v4 dark mode computed styles in Chromium.
- **One thing that confused me:** Having two Neon URLs — `DATABASE_URL` (`-pooler`) for runtime queries and `DIRECT_URL` (unpooled) for migrations — plus Prisma CLI failing to find the root `.env` until `server/prisma.config.ts` explicitly loaded `../.env`.

---

## 6. How I Used AI

- **What AI did:** Helped inspect reference repo licenses, scaffold the monorepo, implement working-day SLA math, transactional optimistic locking, Express REST routes, Vite + React UI screens, dark mode styling, Jest/Supertest suites, Playwright E2E tests, documentation drafts and the retrospective commit breakdown.
- **What I checked:** Verified license headers (`openship` AGPLv3, `Shipment-Tracker` unlicensed), live Neon table counts (`3 / 12 / 12`) and idempotent re-seeding, privacy allowlist assertions on `/api/tracking/lookup`, deterministic Today's Focus ordering, and real browser behavior in Chromium.
- **What it got wrong or I changed:**
  - Initially mapped transient Neon `P1001` connection drops to `500` instead of `503 Service Unavailable`; updated `error-handler.ts` and added `connectWithRetry` on startup.
  - Built dark mode with blue-tinted slate surfaces first; changed it to pure neutral black (`#000000` / `#0a0a0a`) after visual review.
  - Initially used Next.js + NestJS with duplicated request schemas in routes/client; refactored to **Vite + React + Express 5** inside `client/` and `server/` with one shared REST contract in `packages/shared/src/api.ts`.
  - A Playwright dark-mode assertion failed once by reading `backgroundColor` mid-150ms CSS transition; switched it to auto-retrying `toHaveCSS`.

---

## 7. What Is Unfinished, What I'd Do Next & Time Spent

- **Unfinished / known limitations:**
  - No authentication or RBAC on internal `/api/orders/*` endpoints (`actorName` is user-typed).
  - Public holidays are not included in working-day calculations (Mon–Fri only).
  - No rate limiting on the public request and tracking endpoints and no outbound email notifications on status changes.
  - Playwright E2E avoids mutating live Neon rows so the append-only audit log stays clean (mutating transitions, rollbacks, and `409` races are covered by `server/test/orders.api.spec.ts`).
- **What I'd do next:**
  - Add real authentication and RBAC (Staff vs Ops Lead), deriving `actorId`/`actorName` from the verified session.
  - Add rate limiting on `/api/tracking/lookup` and a configurable holiday calendar table.
  - Check with operations staff how often stage alone predicts whether an order can move today.
  - Run automated E2E against a dedicated ephemeral test database so mutating workflows run end-to-end in CI.
- I spent about 4 hours and 45 minutes across two sessions, from 11 pm to 1 am and from 9 am to about 11:45 am IST.
