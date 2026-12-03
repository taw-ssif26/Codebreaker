# CODEBREAKERS: NULL PROTOCOL

> *“You don't learn to code. You learn to control the system.”*
> *“Enter the system. Break the code. Find NULL.”*

A cyberpunk coding adventure built for **CodeBite Camp** students (~13–18). The camp network is compromised by an AI called **NULL**. Students are recruited as **Codebreakers** and learn real programming — commands, variables, conditionals, loops, lists, functions, debugging — by controlling **BYTE**, a small robot trapped inside the hacked system.

This repository is the **full-stack product**: a Next.js 15 front end, a FastAPI + SQLAlchemy API, an Alembic migration chain, a custom safe Python-subset interpreter, and committed test suites on both sides.

---

## Download

A ready-to-ship archive is built from this folder:

```
codebreakers-null-protocol-v1.0.0.zip
```

It contains the full source (frontend, backend, migrations, tests, docs, artwork) —
**no** `node_modules`, `.next`, virtualenv or `.db` files, so unpack it and run
`npm install` / `pip install -r requirements.txt` as shown below.

## Quick start

### 1. API (FastAPI)

```bash
cd backend
pip install -r requirements.txt
# preview mode: SQLite file + auto-created schema
AUTO_CREATE_SCHEMA=true SECRET_KEY=change-me uvicorn app.main:app --host 0.0.0.0 --port 8001
```

### 2. Web app (Next.js 15)

```bash
cd web
npm install
BACKEND_URL=http://127.0.0.1:8001 npm run dev     # http://localhost:3000
```

The browser never talks to the API directly. All calls go to same-origin `/api/*`, which the Next route handler `app/api/[...path]/route.ts` proxies to `BACKEND_URL` and where the login JWT is kept in an **HttpOnly cookie** for the browser session.

### Demo access

| Role | Codename | Access code |
|---|---|---|
| Student | `CB042` | `2026` |
| Admin (Game Master) | `ADMIN` | `1337` |

There is **no public registration**. Students are created or CSV-imported by the admin.

### Checks

```bash
cd backend && python -m pytest -q          # 20 tests
cd web && npm run typecheck && npm test && npm run build   # 13 tests
```

`npm install` currently reports **0 vulnerabilities** (postcss is pinned through an override so Next's bundled copy is patched too).

---

## What the product contains

### Student journey
Landing hero with the neon city → secure access terminal → NULL intrusion cinematic → **Command Center** dashboard → mission board → mission play → completion → finale (`NULL: DEFEATED`, “Restored 8/8”).

### Eight missions, eight concepts
| # | Mission | Concept |
|---|---|---|
| 01 | Wake the Robot | commands |
| 02 | Memory Core | variables |
| 03 | The Gate | conditionals |
| 04 | Clone Protocol | loops |
| 05 | Inventory | lists |
| 06 | The Machine | functions |
| 07 | System Failure | debugging |
| 08 | NULL | final protocol |

### Code → action → consequence
Each mission runs inside a grid world (walls, doors with energy/item/pylon requirements, sentinels, cells, exit). Programs are interpreted by a **custom Python-subset interpreter**, not CPython:

- `lib/pythonEngine.ts` (browser) animates the world, snaps state after every command and reports BYTE's chatter in the console.
- `backend/game_runtime.py` (server) interprets the same subset against the same mission worlds and is the authority for XP. It refuses imports, filesystem/network calls, attribute access outside a small safe set, loops beyond 500 passes / 8,000 statements, `range()` above 500 and recursion deeper than 50 nested calls.
- Submission is two-gated: the backend's allowlist check (`validate_code`) must accept the program **and** its interpreter must satisfy the mission objective before `complete` awards XP.

### Game systems
XP and 7 ranks (Recruit → System Architect), per-mission analytics, achievements (first steps, bug hunter, speedrunner, no-hint, chaos survivor, NULL slayer, explorer, hidden-console “Signal Found”), system map with sequential unlocks, leaderboard, chaos events (mirrored controls + forced-fail surge), optional sound effects (off by default), reduced-motion support and a mobile bottom nav.

### Developer archive
Cinematic reveal of **Md Abu Tawsif** — AI Automation Developer / Software Builder — with skills, philosophy and project links, sourced from `GET /api/developer`.

### Admin / Game Master console
Overview KPIs and mission-performance bars, student creation with CSV import, per-student progress, mission enable/disable, **mission reordering**, XP and time-target editing, **per-mission analytics**, **audit log**, live game controls (pause, chaos), and camp-wide announcements pushed to connected clients over **SSE** (`/api/events`).

---

## Repository layout

```
codebreakers/
├── backend/
│   ├── app/main.py                # FastAPI + SQLAlchemy API, auth, analytics, audit log, SSE
│   ├── app/__init__.py            # package re-exports (uvicorn app.main:app)
│   ├── start.sh                   # Render start command: migrate, then boot
│   ├── game_runtime.py            # safe interpreter + mission worlds + objective checks
│   ├── models.py / requirements.txt
│   ├── migrations/                # Alembic (PostgreSQL-ready)
│   └── tests/                     # test_api.py, test_runtime.py
├── web/
│   ├── app/                       # Next.js 15 App Router, globals.css, API proxy route
│   ├── components/
│   │   ├── GameShell.tsx          # journey, dashboard, missions, admin, finale
│   │   ├── CodeEditor.tsx         # Monaco, custom cb-night theme, beginner-safe options
│   │   └── HoloGlobe.tsx          # limited Three.js globe
│   ├── lib/
│   │   ├── missions.ts            # mission copy, starters, hints
│   │   ├── pythonEngine.ts        # browser interpreter + mission worlds
│   │   └── *.test.ts              # vitest suites (starters + safe preview)
│   └── public/assets/             # city, developer portrait, BYTE sprite, UI previews
├── index.html                     # legacy single-file build (kept for reference)
└── README.md
```

---

## Deployment

See **[DEPLOYMENT.md](DEPLOYMENT.md)** for the full runbook (`render.yaml` and `web/vercel.json` are committed). In short:

- **Frontend → Vercel.** Set `BACKEND_URL` to the Render service URL. Build `npm run build`, output `.next`.
- **Backend → Render.** Root directory `backend`, start command `./start.sh` (runs `alembic upgrade head`, then `uvicorn app.main:app`); environment `DATABASE_URL`, `SECRET_KEY`, `CORS_ORIGINS`, and **`AUTO_CREATE_SCHEMA=false`** so Alembic owns the schema (`alembic upgrade head` in the release/pre-deploy step).
- **Database → Neon PostgreSQL.** `DATABASE_URL=postgresql+psycopg://…?sslmode=require`.

## Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `BACKEND_URL` | web | API base URL used by the `/api/*` proxy |
| `DATABASE_URL` | backend | SQLAlchemy URL (SQLite in preview, PostgreSQL in production) |
| `SECRET_KEY` | backend | JWT signing key — set a real value in production |
| `AUTO_CREATE_SCHEMA` | backend | `true` only for throwaway preview DBs |
| `CORS_ORIGINS` | backend | Comma-separated allowed origins |

## Security model

- No public registration; only admin-created accounts.
- Access codes are stored only as salted PBKDF2-HMAC-SHA256 hashes (150k iterations) and verified in constant time; they are never returned by the API.
- JWT in an HttpOnly, SameSite=Lax cookie set by the Next proxy; admin routes verify the role server-side.
- Student code is parsed with `ast` and interpreted by the sandboxed runtime described above — `eval`, `exec`, `compile`, subprocess, files, and network are never reachable from student source.
- Every sensitive admin action is written to the audit log with actor, action, target and detail.
