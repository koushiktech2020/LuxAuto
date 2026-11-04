<div align="center">

# 🚘 LuxAuto Admin Dashboard

**A full-stack admin panel for a luxury car dealership: inventory, sales, customers, CRM and more, with role-based access control.**

[![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)](https://angular.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A522-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](https://expressjs.com)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%209-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com)
[![Vitest](https://img.shields.io/badge/tests-Vitest-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)

[Features](#-features) · [Tech stack](#-tech-stack) · [Quick start](#-quick-start) · [Scripts](#-scripts) · [Architecture](#-architecture) · [Roles](#-roles--permissions) · [Roadmap](#-known-limits)

</div>

---

## ✨ Features

| | Module | What it does |
| :-: | --- | --- |
| 📊 | **Dashboard** | KPI cards with trend sparklines, sales trend, top brands and user-growth charts, filterable by period and year |
| 🚗 | **Car Management** | Inventory CRUD with search, filters, sorting and pagination |
| 🧾 | **Orders & Sales** | Create and track orders, plus sales insights |
| 👥 | **User Management** | Customer records and activity |
| 💳 | **Transactions** | Payments and refunds (a refund must be negative), each with a quotable reference like `TXN-90822` |
| 📰 | **Content** | Manage site content with status and insights |
| 🧲 | **CRM** | Drag-and-drop Kanban pipeline: move leads between stages, reorder the stages themselves |
| 📈 | **Reports** | Browse reports, download as CSV, manage schedules |
| 🎧 | **Support** | Tickets (`#T-1043`) and support channels |
| 🔐 | **Roles & Team** | Per-module permission matrix and team management |
| ⚙️ | **Settings** | Your own profile, security, change password, business details |
| 🔔 | **Header tools** | Global search across modules, notifications, light / dark theme |

**Also under the hood**

- 🔑 **Secure auth**: short-lived JWT access token plus a rotating, single-use refresh token in an `HttpOnly` cookie; replaying an old refresh token revokes the whole session. Passwords are hashed with bcrypt.
- 🛡️ **Granular permissions**: every module is `none`, `view` or `full` per role, enforced on the server for every request and mirrored by route guards in the client.
- 📦 **One response shape everywhere**: success and error responses share the same six keys, with a `requestId` you can quote when reporting a problem.
- ✅ **Validated at the edge**: every request is checked with [zod](https://zod.dev) before a handler runs, and the server refuses to start with a bad config.
- 🌗 **Light and dark themes**, remembered between visits and applied before first paint.
- ⚡ **Lazy-loaded routes** and signal-based Angular components.

---

## 🧰 Tech stack

| Layer | Technology |
| --- | --- |
| **Client** | Angular 22 (standalone components, signals, lazy routes), SCSS, RxJS, hand-built SVG charts and a shared UI kit |
| **Server** | Node.js 22+, Express 5, TypeScript |
| **Database** | MongoDB with Mongoose 9 |
| **Auth & security** | jsonwebtoken, bcrypt, helmet, cors, cookie-parser, express-rate-limit |
| **Validation & logging** | zod 4, pino and pino-http |
| **Testing** | Vitest on both sides; the server suite runs supertest against a real throwaway MongoDB (`mongodb-memory-server`) |
| **Tooling** | tsx, Prettier, EditorConfig, Angular CLI |

---

## 🚀 Quick start

### Prerequisites

- **Node.js 22 or newer** and npm
- **MongoDB**, either installed locally or started for you with `npm run db:local` (see below)

### 1. Install

```bash
npm run install:all
```

### 2. Configure the server

```bash
cp server/.env.example server/.env
```

Open `server/.env` and set at least `JWT_ACCESS_SECRET` (32+ characters). Generate one with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

### 3. Start a database and add data

No MongoDB installed? Start a development instance (the first run downloads it) and leave it running in its own terminal:

```bash
npm run db:local
```

Then, in another terminal, seed the roles, the admin account and sample data:

```bash
npm run db:seed
```

> 🔑 The seed prints the generated admin password **once**. Copy it, or set `SEED_ADMIN_PASSWORD` in `server/.env` beforehand.

### 4. Run everything

```bash
npm run dev
```

One terminal, one <kbd>Ctrl</kbd>+<kbd>C</kbd> to stop both. Output is colour-tagged `[server]` and `[client]`.

| Service | URL |
| --- | --- |
| 🖥️ Client (Angular) | http://localhost:4200 |
| 🔌 API (Express) | http://localhost:4000/api/v1 |
| ❤️ Health probes | `GET /health` and `GET /ready` on the API |

Sign in with `admin@luxauto.example` (or your `SEED_ADMIN_EMAIL`) and the seeded password.

> The Angular dev server proxies `/api` to the API on port 4000 ([client/proxy.conf.json](client/proxy.conf.json)), so there are no CORS headaches in development.

---

## 📜 Scripts

All commands run from the repository root.

| Command | Description |
| --- | --- |
| `npm run dev` | Run API and client together |
| `npm run client` / `npm run server` | Run just one of them |
| `npm run client:build` / `npm run server:build` | Production builds |
| `npm run server:start` | Run the compiled server from `dist/` |
| `npm run client:test` / `npm run server:test` | Test suites |
| `npm run server:typecheck` | TypeScript check of server source and tests |
| `npm run db:local` | Start a local MongoDB for development (data kept in `server/.data/`) |
| `npm run db:seed` | Roles, admin and sample data |
| `npm run db:seed:admin` | Roles and first admin only (safe in production) |
| `npm run db:seed:data` | Sample data only |
| `npm run db:export` | Export the database to JSON, NDJSON or CSV |
| `npm run db:indexes` | Build and sync indexes |

Handy flags:

```bash
npm run db:seed -- --fresh                 # wipe the sample collections first (never touches admins or roles)
npm run db:seed -- --volume 300            # also generate 300 customers with a year of orders and payments
npm run db:export -- --format csv          # spreadsheet-friendly export
```

---

## 🏗️ Architecture

```
temp_dashboard/
├── client/                     Angular app
│   └── src/app/
│       ├── core/               API layer, auth (guard + interceptor), session, theme, toasts
│       ├── layout/             shell, sidebar, header (global search, notifications)
│       ├── features/           one folder per module: cars, orders, crm, reports, roles ...
│       └── shared/             icons, UI kit (data table, stat card, combobox, charts), utilities
├── server/                     Express API
│   ├── src/
│   │   ├── config/             validated env, logger
│   │   ├── db/                 connection, schema helper, sequences, model registry
│   │   ├── common/             errors, validation, pagination, stats, CSV, middleware
│   │   ├── modules/<feature>/  model · schema (zod) · service · controller · routes [· stats]
│   │   ├── seed/               roles, accounts, sample data, bulk generator
│   │   └── scripts/            seed, export, sync-indexes, local-db
│   └── tests/                  supertest against a real MongoDB
├── dev.mjs                     runs API + client together
└── package.json                root scripts
```

**Request flow on the server**

```
route ─▶ validate (zod) ─▶ controller ─▶ service ─▶ model
                              │             │
                       translates HTTP   holds the rules
```

Controllers only translate HTTP. Services hold the business rules, for example: a car that has orders cannot be deleted, and the last Super Admin cannot be removed.

**Response envelope** (identical for success and failure)

```jsonc
{
  "success": true,
  "statusCode": 200,
  "message": "Cars fetched successfully",
  "data": [ /* ... */ ],
  "meta": { "page": 1, "limit": 20, "total": 57, "totalPages": 3, "requestId": "...", "timestamp": "..." },
  "error": null
}
```

Lists accept `page`, `limit` (max 100), `q`, `sort`, `order` and per-module filters, for example `?status=Sold&brand=Ferrari`.

---

## 🔐 Roles & permissions

Every role grants `none`, `view` or `full` access to each of the ten modules (Dashboard, Car Management, Orders & Sales, User Management, Transactions, Content, CRM, Reports, Support, Settings & Roles).

- `view` lets a role read a module; `full` lets it change data too.
- **Super Admin** can always do everything and is re-asserted on every seed.
- The seed also creates **Manager**, **Sales Executive**, **Support Agent** and **Content Editor**, plus one demo member per role (`db:seed` prints their credentials). Edits you make to the built-in roles survive re-seeding.

---

## 🧪 Testing

```bash
npm run server:test      # API suite: auth, RBAC, response envelope, CRM, cars & orders, seeding
npm run client:test      # Angular component and service specs
```

The server tests spin up a throwaway MongoDB, so no database setup is needed.

---

## 📚 More documentation

- **API reference** (endpoints, auth flow, error codes, seeding, export, configuration): [server/README.md](server/README.md)
- **Environment variables**: [server/.env.example](server/.env.example)
- **Angular CLI notes**: [client/README.md](client/README.md)

---

## 🚧 Known limits

- Reports download as **CSV**; PDF and XLSX answer `501 NOT_IMPLEMENTED` until a renderer is added.
- **Scheduled reports** are stored and managed but nothing runs them yet (needs a job runner and an e-mail provider).
- **Two-factor authentication** is saved as a preference but not yet enforced.
- Search uses case-insensitive substring matching, which is fine for admin-sized data; add text indexes if collections grow large.

---

<div align="center">

Built with ❤️ using Angular, Express and MongoDB.

</div>
