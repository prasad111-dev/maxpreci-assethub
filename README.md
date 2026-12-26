# Maxpreci AssetHub

A full-stack, role-based company asset management portal built with **Next.js 15 (App Router), TypeScript, Prisma and PostgreSQL**. It implements the business logic blueprint: unique asset identity, controlled lifecycle transitions, transaction-safe assignment/return workflows, maintenance tracking, live dashboards and a complete audit trail.

## Features

- **Authentication & sessions** — server-verified database sessions (`Session` table), httpOnly cookies, scrypt password hashing, immediate session revocation on deactivation or password reset.
- **Role-based access on the server** — `ADMIN`, `ASSISTANT`, `EMPLOYEE`. Every server action resolves the actor from the session; the browser never supplies a role.
- **Live dashboard** — real PostgreSQL counts (total assets, available stock, assigned, under repair, active employees), lifecycle distribution, pending return requests and recent audit events.
- **Asset inventory** — create (auto `AST-0001` codes), search/filter, detail page, edit, assignment/maintenance/audit history, status transitions.
- **Employee directory & portal logins** — register (`EMP-0001` codes), edit, activate/deactivate (blocked while assets are still held). Registering a new employee **requires a portal username + temporary password** (3–40 chars, password ≥ 8) and creates their Employee login (`role=EMPLOYEE`, linked to the employee record) in the same transaction. Existing employees without a login can be given one from **Edit employee details** (optional there); existing logins are managed in Administration → User accounts.
- **Assignment desk** — issue only in-stock assets to active employees (serializable transaction prevents double assignment), capture condition/notes, return with condition/note, and see full history (never deleted).
- **Return-for-repair workflow** — a damaged return can automatically open a maintenance record and move the asset to `Under Repair` in the same transaction.
- **Maintenance** — open repair records, vendors, costs, completion outcomes (`In Stock` or `Retired`), full history.
- **Reports** — inventory by status/category/location, open assignments by department, active assignment register, overdue assignments (>30 days), CSV export for assets and assignments.
- **Employee portal (`/my`)** — employees linked to an employee record see only their own assets and can request a return.
- **Audit trail** — who did what, to which record, when; passwords and secrets are never logged.
- **Administration** — user accounts, roles, activation, password resets, linking users to employees, and delegated Assistant permissions.
- **Real-time updates** — Server-Sent Events stream (`/api/events`) backed by a database change token; open dashboards/tables refresh automatically when any user changes data. Falls back to polling if SSE is unavailable.

## Lifecycle rules enforced in the server logic

```
IN_STOCK ──assign──▶ ASSIGNED ──return──▶ IN_STOCK
   │                    └──return + damaged──▶ UNDER_REPAIR
   ├──send for repair──▶ UNDER_REPAIR ──repair complete──▶ IN_STOCK
   │                                         └──beyond repair──▶ RETIRED
   └──retire──▶ RETIRED ──dispose──▶ DISPOSED (terminal)
```

- Direct `IN_STOCK → ASSIGNED` or manual status changes on assigned assets are rejected.
- Closed maintenance records are the only way out of `UNDER_REPAIR`.
- `DISPOSED` is terminal. Invalid transitions return a clear business error.
- Duplicate serial numbers, duplicate open assignments, returns of already-returned assignments, and assignments to inactive employees are rejected.
- Code generation and writes use serializable transactions with bounded retry on contention.

## Roles

| Capability | Administrator | Assistant | Employee |
| --- | --- | --- | --- |
| Dashboard, inventory, employees, reports, audit | Yes | Yes | No |
| Create/edit assets, employees, status changes | Yes | No | No |
| Assign / return assets | Yes | Delegated | Request return only |
| Maintenance records | Yes | Delegated | No |
| User & policy administration | Yes | No | No |
| Own assigned assets (`/my`) | — | — | Yes |

Delegated Assistant permissions are toggled in **Administration → Delegated permissions** (both off by default).

## Run locally

Requirements: Node 20+, PostgreSQL (local or Docker).

```bash
cp .env.example .env          # set DATABASE_URL to your PostgreSQL URL
npm install
npx prisma db push            # create/sync schema
npm run db:seed               # seed accounts + demo inventory
npm run dev                   # http://localhost:3000
```

The local workspace used Docker Postgres on port 5433 and `npm run dev -- -p 3001` (port 3000 was occupied).

### Seeded login accounts

| Role | Username | Password |
| --- | --- | --- |
| Administrator | `admin` | `admin123` |
| Assistant | `assistant` | `assistant123` |
| Employee (linked to Aarav Sharma) | `aarav` | `employee123` |

Override seeded passwords with `ADMIN_PASSWORD`, `ASSISTANT_PASSWORD` and `EMPLOYEE_PASSWORD` when running the seed. Credentials are intentionally not displayed on the login page; distribute them through your internal onboarding process.

## Branding

The interface uses Maxpreci's official wordmark (`public/brand/maxpreci-logo.png`, sourced from [maxprecimachines.com](https://maxprecimachines.com/old/images/logo.png)) and a palette derived from the company blue `#0291C7`. The wordmark is a trademark of Maxpreci Machines Pvt. Ltd. and is used here for the company's internal asset management system.

## Deploy on Render

The repository includes [`render.yaml`](render.yaml), a Render Blueprint that provisions both the PostgreSQL database and the web service.

### Option A — Blueprint (recommended, one click)

1. Repository: **https://github.com/prasad111-dev/maxpreci-assethub**
2. Open the Blueprint deploy page and sign in to Render with GitHub:
   **https://render.com/deploy?repo=https://github.com/prasad111-dev/maxpreci-assethub**
3. Review the blueprint. Optionally enter `ADMIN_PASSWORD` (and `ASSISTANT_PASSWORD` / `EMPLOYEE_PASSWORD`); leave blank for the demo defaults.
4. Click **Apply** and wait for the first deploy to finish (typically 3–5 minutes).
5. Open the service URL (e.g. `https://maxpreci-assethub.onrender.com`) and sign in.

What Render creates:

| Resource | Type | Plan / Region | Purpose |
| --- | --- | --- | --- |
| `maxpreci-assethub` | Web Service (Node 20) | Free · Singapore | Next.js app |
| `maxpreci-assethub-db` | PostgreSQL 16 | Free · Singapore | Application database |

How the first boot works (`npm run start:render`):
`prisma db push` syncs the schema → `scripts/ensure-seed.js` checks for existing users and runs `prisma/seed.js` **only if the database is empty** → `next start` listens on Render's `PORT`. Later deploys/restarts skip seeding, so real data is never overwritten. Set `SKIP_AUTO_SEED=true` to disable auto-seeding entirely.

### Option B — Manual setup in the Render dashboard

1. **New → PostgreSQL** (Free, Singapore). Copy the **Internal Database URL**.
2. **New → Web Service** → connect `prasad111-dev/maxpreci-assethub`.
   - Runtime: **Node** · Region: **Singapore**
   - Build command: `npm ci && npm run build`
   - Start command: `npm run start:render`
   - Health check path: `/login`
3. Environment variables:
   - `DATABASE_URL` = the Internal Database URL
   - `NODE_VERSION` = `20.20.2`
   - `ADMIN_PASSWORD` (optional; recommended)
4. Deploy, then sign in and change all seeded passwords in **Administration**.

### Render notes

- Real-time updates work because Render Web Services are long-lived Node processes (SSE stays connected).
- Free web services sleep after 15 minutes of inactivity; the next request takes roughly a minute to wake.
- Render's free PostgreSQL instances expire after 30 days (Render policy). For real company use, upgrade the database and web service to a paid plan and enable backups.
- Server secrets (`DATABASE_URL`, passwords) live only in Render's environment variables; `.env` is git-ignored.

## Deploy on Vercel (alternative)

1. Create a managed PostgreSQL database (Neon, Supabase, Vercel Postgres, etc.).
2. Push this repository to Git and import it in Vercel.
3. Set environment variables: `DATABASE_URL` (pooled connection URL with TLS) and optionally `ADMIN_PASSWORD`.
4. Apply the schema from a controlled environment: `npx prisma db push` (use `prisma migrate deploy` with committed migrations for production).
5. Seed initial accounts: `npm run db:seed` against the production `DATABASE_URL`.
6. Sign in, change all seeded passwords in Administration, enable backups and review logs.

## Project structure

```
app/
  login/                  sign-in page
  (app)/                  authenticated shell (sidebar, live refresh)
    page.tsx              dashboard
    assets/               inventory list, new, detail + workflows
    employees/            directory, new, detail
    assignments/          issue + return desk + history
    maintenance/          open repairs + history
    reports/              inventory distribution, register, overdue
    audit/                audit trail
    admin/                users, roles, delegated permissions
    my/                   employee self-service portal
  api/events/             realtime SSE stream
  api/export/[type]/      CSV exports (assets, assignments)
prisma/
  schema.prisma           data model
  seed.js                 accounts, policy and demo data
scripts/
  ensure-seed.js          first-boot seed check for fresh deployments
render.yaml               Render Blueprint (web service + PostgreSQL)
src/
  lib/asset-logic.ts      central business rules & queries
  lib/actions.ts          authenticated server actions
  lib/auth.ts             sessions, guards
  lib/password.ts         scrypt hashing + session tokens
  components/             forms, buttons, navigation, icons, realtime listener
public/
  brand/maxpreci-logo.png official Maxpreci wordmark
  (app/icon.svg)          navy/blue favicon with M motif
```

## Verification performed

- `npx tsc --noEmit` and `npm run build` pass.
- End-to-end HTTP checks (seeded DB): auth redirects, bad login, admin dashboard metrics, all pages, asset creation (`AST` code, audit event), duplicate serial rejection, assign → double-assign block, return with repair → maintenance → complete repair, lifecycle transition guards (retired → disposed, disposed terminal, no manual assignment), employee portal return request, assistant permission blocks + delegated permission toggle, user creation/login/session revocation, CSV exports, SSE ready + real-time update event.

## Before production

- Replace seeded passwords before go-live.
- Use committed Prisma migrations (`prisma migrate`) and least-privilege database credentials with TLS.
- Add automated test suite in CI, rate limiting on login, and backup/restore drills.
- SSE connections on serverless functions are time-limited; the client automatically falls back to polling and reconnects.
