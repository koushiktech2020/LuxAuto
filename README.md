<div align="center">

# 🚘 LuxAuto Admin Dashboard

**A full-stack admin panel for a luxury car dealership: inventory, sales, customers, CRM and more, with role-based access control.**

[![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)](https://angular.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A522-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](https://expressjs.com)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%209-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com)
[![Vitest](https://img.shields.io/badge/tests-Vitest-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)

[Features](#-features) · [Screenshots](#-screenshots) · [Tech stack](#-tech-stack) · [Quick start](#-quick-start) · [Scripts](#-scripts) · [Architecture](#-architecture) · [Roles](#-roles--permissions) · [Roadmap](#-known-limits)

<br />

<img src="docs/screenshots/dashboard-light.png" alt="LuxAuto dashboard in the light theme: KPI cards, monthly sales trend, user growth and top brands" width="900" />

<sub>The dashboard in the light theme, with the seeded sample data.</sub>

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

## 📸 Screenshots

Every screenshot below is the real app in the light theme, running on the data from `npm run db:seed -- --volume 150`. Names, cars and amounts are generated demo data.

### Sign in and dashboard

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/login.png" alt="Sign-in page" /></td>
    <td width="50%"><img src="docs/screenshots/dashboard-dark.png" alt="Dashboard in the dark theme" /></td>
  </tr>
  <tr>
    <td align="center"><b>Sign in</b><br />Team accounts only. Login and refresh are rate limited.</td>
    <td align="center"><b>Dashboard (dark theme)</b><br />Same page as the hero image. The theme toggle is in the header and the choice is remembered.</td>
  </tr>
</table>

### Day-to-day modules

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/cars.png" alt="Car Management: inventory table with status filters and search" /></td>
    <td width="50%"><img src="docs/screenshots/add-car-dialog.png" alt="Add car dialog with brand combobox and validation hints" /></td>
  </tr>
  <tr>
    <td align="center"><b>Car Management</b><br />Inventory with status chips, search, sorting, pagination, CSV export.</td>
    <td align="center"><b>Add car dialog</b><br />Searchable brand picker and required-field validation.</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/orders.png" alt="Orders and Sales: recent orders table with sales by channel and payment method" /></td>
    <td><img src="docs/screenshots/users.png" alt="User Management: customer records table" /></td>
  </tr>
  <tr>
    <td align="center"><b>Orders &amp; Sales</b><br />Order tracking from booking to delivery, plus sales by channel and payment method.</td>
    <td align="center"><b>User Management</b><br />Customer records and activity.</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/transactions.png" alt="Transactions: payments and refunds with references like TXN-90822" /></td>
    <td><img src="docs/screenshots/content.png" alt="Content: site content items with status and insights" /></td>
  </tr>
  <tr>
    <td align="center"><b>Transactions</b><br />Payments and refunds, each with a quotable reference.</td>
    <td align="center"><b>Content</b><br />Site content with status and insights.</td>
  </tr>
</table>

### CRM, reports and support

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/crm.png" alt="CRM Kanban board with leads grouped by pipeline stage" /></td>
    <td width="50%"><img src="docs/screenshots/reports.png" alt="Reports: available reports with download buttons and scheduled reports" /></td>
  </tr>
  <tr>
    <td align="center"><b>CRM pipeline</b><br />Drag leads between stages. The stages themselves can be reordered too.</td>
    <td align="center"><b>Reports</b><br />Download reports and manage schedules. Only CSV works today, see <a href="#-known-limits">known limits</a>.</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/support.png" alt="Support: tickets table, contact channels and support hours" /></td>
    <td><img src="docs/screenshots/settings.png" alt="Settings: profile, business details, notifications, theme and security" /></td>
  </tr>
  <tr>
    <td align="center"><b>Support</b><br />Tickets (<code>#T-1042</code>), contact channels and support hours.</td>
    <td align="center"><b>Settings</b><br />Your own profile, business details, notification preferences, theme and password.</td>
  </tr>
</table>

### Roles and permissions

<img src="docs/screenshots/roles.png" alt="Roles page with the permission matrix: None, View or Full per module for each role" width="900" />

Each cell of the **permission matrix** is `None`, `View` or `Full` for one role and one module. Click a cell to change it. The built-in roles stay fixed, and the Super Admin column is locked. See [Roles & permissions](#-roles--permissions).

> 💡 The sidebar adapts to the signed-in role: a module a role cannot access is hidden and its route is guarded. Try signing in as `support@luxauto.example` (the seed prints the password) and compare.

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

> The Angular dev server proxies `/api` to the API on port 4000 ([client-portal/proxy.conf.json](client-portal/proxy.conf.json)), so there are no CORS headaches in development.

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
├── client-portal/              Angular app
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
├── docs/screenshots/           images used in this README
├── dev.mjs                     runs API + client together
└── package.json                root scripts
```

**The big picture**

```mermaid
flowchart LR
    Browser["🖥️ Browser<br/>Angular 22 client<br/>:4200"]
    Proxy["ng serve proxy<br/>/api → :4000<br/>(dev only)"]
    API["🔌 Express 5 API<br/>/api/v1<br/>:4000"]
    DB[("🍃 MongoDB<br/>Mongoose 9")]

    Browser -- "HTTP + Bearer token<br/>(refresh token in HttpOnly cookie)" --> Proxy
    Proxy --> API
    API -- "queries" --> DB
```

In production, serve the built client from any static host or reverse proxy and point `/api` at the API, so the browser still sees one origin.

**Request flow on the server**

```mermaid
flowchart LR
    R["route"] --> V["validate<br/>(zod)"] --> C["controller"] --> S["service"] --> M[("model")]
    A["authenticate<br/>+ requireAccess"] -. "runs before the route" .-> R
```

Controllers only translate HTTP. Services hold the business rules, for example: a car that has orders cannot be deleted, and the last Super Admin cannot be removed.

**Sign-in and token refresh**

```mermaid
sequenceDiagram
    autonumber
    participant B as Angular client
    participant A as Express API
    participant D as MongoDB

    B->>A: POST /auth/login (email, password)
    A->>D: find admin, check bcrypt hash
    A-->>B: access token (JWT, 15 min) + refresh token in HttpOnly cookie

    B->>A: GET /cars with Authorization: Bearer token
    A->>D: load admin and current role
    A-->>B: 200 data (or 403 if the role lacks access)

    Note over B,A: 15 minutes later the access token expires
    B->>A: GET /cars (expired token)
    A-->>B: 401
    B->>A: POST /auth/refresh (cookie is sent automatically)
    A->>D: mark old refresh token used, store a new one
    A-->>B: new access token + new refresh cookie
    B->>A: repeat GET /cars with the new token
    A-->>B: 200 data

    Note over B,A: If an already-used refresh token is replayed,<br/>the whole session chain is revoked.
```

The client's [auth interceptor](client-portal/src/app/core/auth/auth.interceptor.ts) handles the 401, the refresh and the retry (steps 8 to 13) transparently, so a user never notices an expired token. If the refresh itself is refused, the user is sent to the login page.

**How a permission is checked**

```mermaid
flowchart TD
    Req["Request with Bearer token"] --> Auth{"Token valid and<br/>admin active?"}
    Auth -- "no" --> E401["401 Unauthorized"]
    Auth -- "yes" --> Role["Load the admin's current role<br/>from the database"]
    Role --> Need{"Module access ≥ needed?<br/>GET needs view, changes need full"}
    Need -- "no" --> E403["403 Forbidden"]
    Need -- "yes" --> Handler["Controller runs"]
```

Because the role is loaded on every request, changing a role or disabling an account takes effect on the next call, not when the token expires. The client mirrors the same rules with route guards and by hiding sidebar items, but the server is the authority.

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
- **Angular CLI notes**: [client-portal/README.md](client-portal/README.md)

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
