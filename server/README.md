# LuxAuto API

Express 5 + MongoDB (Mongoose) + TypeScript. Everything the admin dashboard shows (cars, orders,
customers, payments, CRM pipeline, reports, tickets, roles, statistics) is stored in the
database and served from here.

- **Validation**: every request is checked with [zod](https://zod.dev) before a handler runs.
- **Auth**: short-lived JWT access token + rotating refresh token in an HTTP-only cookie,
  passwords hashed with bcrypt.
- **Permissions**: roles grant `none` / `view` / `full` access per module and are checked on
  every request.
- **Clients never see `_id`**: every resource has a string `id`.

## Quick start

From the repository root (or `cd server` and drop the `db:`/`server` prefixes):

```bash
npm run install:server
cp server/.env.example server/.env     # then edit it (see "Configuration")

npm run db:local        # no MongoDB installed? starts one for development (first run downloads it)
npm run db:seed         # roles + the admin account + sample data  (prints the passwords once)
npm run server          # API on http://localhost:4000, restarts on change
```

Sign in with the admin e-mail from `.env` (`SEED_ADMIN_EMAIL`, default `admin@luxauto.example`)
and the password the seed printed (or `SEED_ADMIN_PASSWORD`).

## Commands

| Command (run in `server/`)  | What it does                                                          |
| ---------------------------- | --------------------------------------------------------------------- |
| `npm run dev`                | API with auto-restart                                                 |
| `npm run build` / `start`    | Compile to `dist/` / run the compiled server                          |
| `npm test`                   | Full test suite against a real throwaway MongoDB                      |
| `npm run typecheck`          | TypeScript check of source and tests                                  |
| `npm run seed:admin`         | Roles + first admin only. Safe in production                          |
| `npm run seed:data`          | Sample cars, orders, users... + one demo member per role              |
| `npm run seed`               | Both                                                                  |
| `npm run db:export`          | Export the database to files (below)                                  |
| `npm run db:indexes`         | Build/sync indexes (production never builds them on start)            |
| `npm run db:local`           | Local MongoDB for development, data kept in `server/.data/`           |

### Seeding

```bash
npm run seed -- --fresh          # wipe the sample collections first (never touches admins/roles)
npm run seed -- --volume 300     # also generate 300 customers with orders and payments over the last year
npm run seed:data -- --force     # sample data is refused when NODE_ENV=production unless forced
```

Seeding is idempotent: collections that already have data are skipped, an existing admin is left
untouched, and edits to the built-in roles survive (only **Super Admin** is re-asserted, because
it must always be able to do everything). Sample dates are shifted so the data always looks
"current", which keeps the last-30-days statistics meaningful.

### Exporting

```bash
npm run db:export                                   # every collection -> exports/<timestamp>/*.json
npm run db:export -- --format csv                   # spreadsheet-friendly (ids as `id`, ISO dates)
npm run db:export -- --format ndjson --collections cars,orders --out ./backup
```

`json` and `ndjson` are MongoDB Extended JSON, so `mongoimport` loads them back unchanged. Password
hashes and refresh tokens are **left out** unless you pass `--include-sensitive`. Each export
folder also gets a `manifest.json` (time, database, document counts). For full-fidelity production
backups prefer `mongodump`; this command is for portable data and reporting.

## Configuration

All settings are environment variables, validated at start-up (the server refuses to run with a
bad config and says what is wrong). See [`.env.example`](.env.example).

| Variable                                    | Notes                                                          |
| ------------------------------------------- | -------------------------------------------------------------- |
| `MONGODB_URI`                               | Required                                                       |
| `JWT_ACCESS_SECRET`                         | Required, 32+ chars. The placeholder is rejected in production |
| `CLIENT_ORIGINS`                            | Comma-separated browser origins allowed by CORS                |
| `ACCESS_TOKEN_TTL_SECONDS`, `REFRESH_TOKEN_TTL_DAYS` | Default 900 s and 7 days                              |
| `BCRYPT_ROUNDS`                             | Default 12                                                     |
| `TRUST_PROXY`, `COOKIE_SAMESITE`            | Set `TRUST_PROXY=1` behind a reverse proxy                     |
| `SEED_ADMIN_NAME/EMAIL/PASSWORD`            | Used by `seed:admin`; empty password = generate and print one  |

> A `#` starts a comment in `.env`; put quotes around passwords that contain one.

## API conventions

Base path `/api/v1`. Health probes: `GET /health` (alive) and `GET /ready` (database connected).

**Every response, success or failure, has the same six keys**, in this order:

```jsonc
{
  "success": true,            // true for 2xx, false otherwise
  "statusCode": 200,          // the HTTP status, repeated in the body
  "message": "Cars fetched successfully",
  "data": [ ... ],            // the result; null for deletes, actions and errors
  "meta": {                   // always an object
    "page": 1, "limit": 20, "total": 57, "totalPages": 3,   // lists only
    "requestId": "941984e1-...", "timestamp": "2026-10-27T07:21:05.984Z"
  },
  "error": null               // null on success
}
```

A failure keeps the same keys: `data` is `null` and `error` explains:

```jsonc
{
  "success": false,
  "statusCode": 422,
  "message": "Request validation failed",
  "data": null,
  "meta": { "requestId": "bdd201f1-...", "timestamp": "..." },
  "error": {
    "code": "VALIDATION_ERROR",
    "details": [{ "path": "body.year", "message": "Invalid input: expected number, received string" }]
  }
}
```

- `error.code` is the stable value to branch on; `message` is for people. `error.details` is a list of
  field problems for validation errors and `null` otherwise (the key is always there).
- `meta.requestId` is also the `x-request-id` response header: quote it when reporting a problem.
- Deletes and actions answer **200 with a body** (`data: null` and a message), never an empty 204, so a
  client can always parse JSON. The one exception is a file download (`GET /reports/:id/download`),
  which returns the file itself; if it fails, the failure is the JSON above.
- Created resources answer 201.

Error codes: `VALIDATION_ERROR` 422 · `BAD_REQUEST` 400 · `UNAUTHORIZED`/`INVALID_TOKEN` 401 ·
`FORBIDDEN` 403 · `NOT_FOUND` 404 · `CONFLICT` 409 · `TOO_MANY_REQUESTS` 429 · `NOT_IMPLEMENTED` 501 ·
`SERVICE_UNAVAILABLE` 503 · `INTERNAL_ERROR` 500.

In code, controllers never write JSON themselves: they call `ok`, `created`, `paged` or `done` from
[`src/common/response.ts`](src/common/response.ts), and every error goes through the error handler, so
the shape cannot drift.

**Lists** accept `page`, `limit` (max 100), `q` (search), `sort`, `order=asc|desc` plus the
module's filters (e.g. `?status=Sold&brand=Ferrari`). Unknown sort columns are rejected.

**Ids and numbers**: `id` is the database id. Records people quote have a separate field:
orders `number` (`#ORD-2042`), transactions `reference` (`TXN-90822`), tickets `number` (`#T-1043`).

**Dates** are ISO 8601 strings; the client formats them. Where the old mock used relative or
formatted text, the field is now a real date:

| Was (mock)         | Now                             |
| ------------------ | ------------------------------- |
| cars `listed`      | `listedAt`                      |
| orders `date`      | `orderedAt`                     |
| users `joined`     | `createdAt`                     |
| users `lastActive` | `lastActiveAt`                  |
| transactions `date`| `occurredAt`                    |
| content `updated`  | `updatedAt`                     |
| tickets `updated`  | `updatedAt`                     |
| reports `lastGenerated` | `lastGeneratedAt`          |
| schedules `nextRun`| `nextRunAt`                     |
| orders `customer`, `car` | `customerName`, `carLabel` (plus `customerId`, `carId` to send when creating) |

**Statistics** come from `GET /<module>/stats` as cards (`id`, `title`, `value`, `format`,
`change`, `icon`, `trend[8]`, optional `caption`/`display`), computed from the data: `change` is
against the previous 30 days and `trend` is eight weekly points.

## Authentication

1. `POST /auth/login` `{ email, password }` → `{ data: { accessToken, expiresIn, admin } }` and a
   `luxauto_rt` refresh cookie (`HttpOnly`, `SameSite=Strict`, path `/api/v1/auth`, `Secure` in production).
2. Send `Authorization: Bearer <accessToken>` on every other call.
3. On `401 INVALID_TOKEN`, call `POST /auth/refresh` (cookie, no body) for a new pair. Each refresh
   token works **once**; replaying an old one revokes the whole session, so a client must not fire
   two refreshes at the same time.
4. `POST /auth/logout` revokes the session. `POST /auth/change-password` ends all other sessions.

The browser must send credentials (`withCredentials: true` in Angular) and the client origin must
be listed in `CLIENT_ORIGINS`.

## Endpoints

Permission = the role matrix module; `view` for reading, `full` for anything that changes data.

| Area                  | Routes                                                                              | Module |
| --------------------- | ----------------------------------------------------------------------------------- | ------ |
| Auth                  | `POST /auth/login · /refresh · /logout · /change-password`, `GET /auth/me`          | -      |
| Dashboard             | `GET /dashboard` (`?period=&year=`), `/dashboard/sales`, `/dashboard/user-growth`   | dashboard |
| Cars                  | CRUD on `/cars`, `GET /cars/stats`                                                  | cars |
| Orders                | CRUD on `/orders`, `/orders/stats`, `/orders/insights`                              | orders |
| Customers             | CRUD on `/users`, `/users/stats`                                                    | users |
| Transactions          | CRUD on `/transactions`, `/transactions/stats`                                      | transactions |
| Content               | CRUD on `/content`, `/content/stats`, `/content/insights`                           | content |
| CRM                   | `GET /crm/board · /stats · /stages`, `PUT /crm/stages/order`, `POST /crm/leads`, `PATCH /crm/leads/:id`, `PATCH /crm/leads/:id/move`, `DELETE /crm/leads/:id` | crm |
| Reports               | `GET /reports · /reports/stats · /reports/:id/download?format=CSV`, CRUD on `/reports/schedules` | reports |
| Support               | CRUD on `/support/tickets`, `/support/tickets/stats`, `GET /support/channels`       | support |
| Roles                 | CRUD on `/roles`, `GET /roles/stats`                                                | settings |
| Team                  | CRUD on `/team`, `POST /team/:id/reset-password`                                    | settings |
| Settings              | `GET/PATCH /settings` (business section needs `settings: full`)                     | own account |
| Notifications, search | `GET /notifications`, `POST /notifications/read-all`, `PATCH /notifications/:id/read`, `GET /search?q=` | any signed-in admin |

`PATCH /crm/leads/:id/move` takes `{ stageId, index }` and renumbers the column, so the drag and
drop order is what gets stored. `PUT /crm/stages/order` takes `{ stageIds: [...] }` (every stage once).

## Project layout

```
src/
  server.ts, app.ts          start-up and Express setup
  config/                    env (validated), logger
  db/                        connection, schema helper, sequences, model registry
  common/                    errors, validation, pagination, stats, csv, middleware
  modules/<feature>/         model · schema (zod) · service · controller · routes [· stats]
  routes/index.ts            mounts every module under /api/v1
  seed/                      roles, accounts, sample data, bulk generator
  scripts/                   seed, export, sync-indexes, local-db
tests/                       supertest + a real MongoDB (mongodb-memory-server)
```

Each request flows `route → validate (zod) → controller → service → model`. Controllers only
translate HTTP; services hold the rules (e.g. a refund must be negative, a car with orders cannot
be deleted, the last Super Admin cannot be removed).

## Known limits

- **Reports** download as CSV. PDF and XLSX are listed on reports that offer them and answer
  `501 NOT_IMPLEMENTED` until a renderer is added.
- **Scheduled reports** are stored and managed, but nothing runs them yet (that needs a job runner
  and an e-mail provider). Same for e-mail on password reset: admins reset team passwords with
  `POST /team/:id/reset-password`.
- **Two-factor** is stored as a preference (`security.twoFactorEnabled`) but not enforced.
- Search uses case-insensitive substring matching, which is fine for admin-sized data; add text
  indexes if the collections grow into the hundreds of thousands.
