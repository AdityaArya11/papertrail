# PaperTrail — Document Order Management & Tracking System

**Live demo** [papertrail-lovat-gamma.vercel.app](https://papertrail-lovat-gamma.vercel.app/)

PaperTrail is a full-stack document order management and tracking system built as a modular TypeScript monorepo using **Vite + React + React Router** on the frontend and **Node.js + Express 5 + Prisma 6 + Neon Serverless PostgreSQL** on the backend, communicating via a strict **REST API**.

---

## Architecture

```text
papertrail-vite-express/
├── server/                  # Node.js + Express 5 REST API + Prisma 6 + Zod + OpenAPI
│   ├── prisma/              # Schema, migrations, idempotent seed, 12 sample orders
│   ├── src/
│   │   ├── common/          # HttpError classes, centralized errorHandler, Zod validator
│   │   ├── config/          # Zod environment validation (centralized REFERENCE_DATE)
│   │   ├── history/         # Append-only audit event recording & lookup
│   │   ├── orders/          # Transactional workflow orchestration & filtering
│   │   ├── prioritization/  # Deterministic Today's Focus recommendation engine
│   │   ├── prisma/          # PrismaClient factory & transient Neon retry helper
│   │   ├── routes/          # REST routers: /health, /orders, /tracking
│   │   ├── sla/             # Timezone-safe working-day SLA calculator & classifier
│   │   ├── tracking/        # Order enrichment & public customer-safe lookup
│   │   ├── workflow/        # Pure state-transition rules & validation
│   │   ├── app.ts           # Express app factory (used by main.ts and Supertest)
│   │   ├── main.ts          # Entrypoint, DB connect, graceful shutdown
│   │   └── openapi.ts       # OpenAPI 3.0 spec served at /api/docs & /api/docs.json
│   └── test/                # Jest + Supertest unit and API test suites
├── client/                  # Vite 7 + React 19 + React Router 7 + Tailwind CSS v4
│   ├── index.html           # Entry HTML with pre-paint dark mode script
│   ├── vite.config.ts       # Vite config with @tailwindcss/vite & @papertrail/shared interop
│   └── src/
│       ├── App.tsx          # Routes: /, /orders/:id, /tracking, 404
│       ├── main.tsx         # React root + BrowserRouter + ThemeProvider
│       ├── index.css        # Tailwind v4 tokens (light + pure-black dark mode)
│       ├── components/      # Dashboard, Today's Focus, detail view, timeline, dialog, theme
│       └── lib/             # Typed REST client (api.ts), config, display labels
├── packages/
│   └── shared/              # Shared REST API contract (api.ts), enums, Zod schemas, DTO types
└── e2e/                     # Playwright end-to-end tests
```

```mermaid
flowchart LR
  Ops["Operations User (Browser)"] --> Web["Vite + React SPA (client)"]
  Cust["Customer (Browser)"] --> Web
  Web -->|"REST /api/* (JSON)"| API["Node.js + Express 5 API (server)"]
  Shared["@papertrail/shared (REST contract & types)"] -.-> Web
  Shared -.-> API
  API -->|"Pooled DATABASE_URL"| Neon["Neon Serverless PostgreSQL 17"]
  CLI["Prisma CLI Migrations"] -->|"Direct DIRECT_URL"| Neon
```

---

## Technology Stack

- **Frontend:** Vite 7, React 19, React Router 7, TypeScript 5.9, Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`, `class-variance-authority`, pure neutral-black dark mode (`#000000` / `#0a0a0a`).
- **Backend:** Node.js, Express 5 (native async error forwarding), Zod validation, `cors`, `swagger-ui-express` (OpenAPI 3.0 at `/api/docs`), Prisma 6.19.3.
- **Database:** Neon Serverless PostgreSQL 17 (pooled `DATABASE_URL` at runtime, direct `DIRECT_URL` for migrations).
- **Shared Package:** `@papertrail/shared` holds enums, constants, `DEFAULT_REFERENCE_DATE = '2027-01-11'`, Zod schemas, and DTO types.
- **Testing:** Jest 29, Supertest 7, Playwright.

---

## Local Setup (3 Commands After Configuring `.env`)

1. Copy `.env.example` to `.env` and fill in your Neon pooled `DATABASE_URL` and direct `DIRECT_URL` (keep `?sslmode=require`).
2. Run:

```bash
pnpm install
pnpm db:setup
pnpm dev
```

- **Frontend:** `http://localhost:3000` (customer tracking at `http://localhost:3000/tracking`)
- **REST API:** `http://localhost:3001/api`
- **Swagger / OpenAPI Docs:** `http://localhost:3001/api/docs` (`GET /api/docs.json`)

_(Optional: to override frontend env defaults, copy `VITE_API_URL` and `VITE_REFERENCE_DATE` into `client/.env`.)_

---

## REST API Endpoints

| Method | Endpoint                          | Purpose                                                                                      | Key Statuses               |
| ------ | --------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------- |
| `GET`  | `/api/health`                     | Service & live DB health check + `referenceDate`                                             | `200`, `503`               |
| `GET`  | `/api/orders/summary`             | KPI counts (`total`, `open`, `late`, `atRisk`, `onHold`, `delivered`)                        | `200`                      |
| `GET`  | `/api/orders/priorities?limit=10` | Deterministic **Today's Focus** queue (`limit`: `1..100`)                                    | `200`, `400`               |
| `GET`  | `/api/orders`                     | List orders (`stage`, `late`, `atRisk`, `search`, `sortBy`, `sortOrder`, `page`, `pageSize`) | `200`, `400`               |
| `GET`  | `/api/orders/:id`                 | Detailed order view with SLA info, `allowedActions`, `history`, `timeline`                   | `200`, `404`               |
| `POST` | `/api/orders/:id/advance`         | `{ actorName, expectedStage?, expectedUpdatedAt? }`                                          | `200`, `400`, `404`, `409` |
| `POST` | `/api/orders/:id/hold`            | `{ actorName, reason, expectedStage?, expectedUpdatedAt? }`                                  | `200`, `400`, `404`, `409` |
| `POST` | `/api/orders/:id/resume`          | `{ actorName, expectedStage?, expectedUpdatedAt? }`                                          | `200`, `400`, `404`, `409` |
| `GET`  | `/api/orders/:id/history`         | Chronological append-only audit log                                                          | `200`, `404`               |
| `POST` | `/api/tracking/lookup`            | Public lookup: `{ reference, email }` → customer-safe DTO only                               | `200`, `400`, `404`        |

---

## Business Rules & Data Notes

- **Service SLA targets:** `POLICE_CERT = 10`, `APOSTILLE = 7`, `FINGERPRINT = 3` working days (Mon–Fri, ignoring weekends and public holidays; Day 1 = first working day after `receivedOn`).
- **Centralized reference date:** `DEFAULT_REFERENCE_DATE = '2027-01-11'` (overridable via `REFERENCE_DATE` / `VITE_REFERENCE_DATE`).
- **SLA classification:** `COMPLETED` (`DELIVERED`, never late/at-risk), `LATE` (`dueDate < today`), `AT_RISK` (`dueDate` today or within next 2 working days), `NORMAL` (beyond 2 working days). SLA clocks keep counting while `ON_HOLD`.
- **Workflow:** `RECEIVED → DOCS_CHECKED → SUBMITTED → ISSUED → DELIVERED`; any non-`DELIVERED` active stage can be placed `ON_HOLD` (non-empty `reason` required, prior stage saved in `heldFrom`); `Resume` restores `heldFrom` and clears both fields.
- **Concurrency & audit:** Conditional `updateMany` optimistic locking inside Prisma `$transaction` returns `409 Conflict` on races; `order_events` is append-only.
- **Sample data anomalies preserved:** `PT-1003` email normalized to `mei.tanaka@example.com` (original stored in event metadata), `PT-1007` & `PT-1008` preserved distinctly, `PT-1009` preserved with `holdReason: null` and flagged `MISSING_HOLD_REASON`.

## Today's Focus Prioritisation

`GET /api/orders/priorities?limit=10` excludes `DELIVERED` and `ON_HOLD` orders, ranks `LATE → AT_RISK → NORMAL`, and breaks ties deterministically by earliest SLA due date, earliest customer `neededBy` (present before absent), oldest `receivedOn`, and order `reference`. It prioritizes **SLA urgency only**, not estimated handling duration or external dependency readiness.

**Question for the operations lead:** _"Besides SLA urgency, what determines whether an open order can be progressed right now (document readiness, external authority dependencies, or expected handling time)?"_

## Known Limitations

- **No authentication or RBAC:** Internal `/api/orders/*` endpoints rely on typed `actorName` only (not required by assessment; required for production).
- **Public holidays ignored** in SLA working-day math.
- **Transient Neon cold-starts:** Mapped to `503 Service Unavailable` in `errorHandler`.
- **Time spent:** `[INSERT ACTUAL HOURS]`

## Scripts

```bash
pnpm build         # Build shared, api, and web
pnpm typecheck     # TypeScript checks across workspace
pnpm lint          # ESLint
pnpm format:check  # Prettier
pnpm test          # Jest + Supertest suites
pnpm test:e2e      # Playwright E2E suite
```
