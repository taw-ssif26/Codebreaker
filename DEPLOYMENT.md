# Deployment — CODEBREAKERS: NULL PROTOCOL

Three moving parts:

```
Vercel (Next.js 15 front end)  ──/api/*──▶  Render (FastAPI)  ──▶  Neon (PostgreSQL)
```

The browser only ever calls **same-origin** `/api/*`. The Next.js route handler
`web/app/api/[...path]/route.ts` proxies those requests to `BACKEND_URL` and keeps the
login JWT in an **HttpOnly, SameSite=Lax cookie**. Nothing secret ships to the client.

Estimated time: ~25 minutes. Everything below is copy-pasteable.

---

## 0 · Prerequisites

| Tool | Version | Check |
|---|---|---|
| Node.js | 20+ | `node -v` |
| Python | 3.11+ | `python3 -V` |
| Git | any | `git --version` |
| Accounts | Neon, Render, Vercel (all free tier) | — |

---

## 1 · Run it locally first (sanity check)

```bash
# terminal 1 — API
cd codebreakers/backend
python3 -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
AUTO_CREATE_SCHEMA=true SECRET_KEY=dev-secret uvicorn app.main:app --host 0.0.0.0 --port 8001
# → http://127.0.0.1:8001/health  ⇒  {"status":"SYSTEM READY", ...}

# terminal 2 — web
cd codebreakers/web
npm install
BACKEND_URL=http://127.0.0.1:8001 npm run dev
# → http://localhost:3000
```

Sign in with `CB042` / `2026` (student) or `ADMIN` / `1337` (Game Master).

Run the test suites before you deploy anything:

```bash
cd codebreakers/backend && python -m pytest -q     # 20 passed
cd codebreakers/web && npm run typecheck && npm test && npm run build   # 13 passed
```

> `npm install` should report **0 vulnerabilities**. If you regenerate the lockfile on
> an older npm and see postcss advisories, `npm install` again — the `overrides` entry in
> `package.json` patches Next's bundled copy.

---

## 2 · Neon PostgreSQL

1. <https://console.neon.tech> → **New Project** → pick the region closest to your students.
2. Dashboard → **Connect** → copy the connection string. It looks like:
   ```
   postgresql://USER:PASSWORD@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require
   ```
3. Convert it for psycopg 3 — **`postgresql+psycopg://`**:
   ```
   postgresql+psycopg://USER:PASSWORD@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require
   ```
   Keep this; it becomes `DATABASE_URL` in step 3.

No manual table creation is needed — Alembic owns the schema.

---

## 3 · Render (API)

### Option A — Blueprint (uses the committed `render.yaml`)

1. Push this repository to GitHub.
2. Render → **New** → **Blueprint** → select the repo.
3. Render reads `render.yaml` and creates the `codebreakers-api` service
   (root `backend`, pre-deploy `alembic upgrade head`, health check `/health`).
4. When prompted, fill the two `sync: false` variables:
   - `DATABASE_URL` → the Neon string from step 2
   - `CORS_ORIGINS` → `https://<your-app>.vercel.app` (you can fill this after step 4)
5. **Apply**. Wait for the first deploy + pre-deploy migration to finish.

### Option B — Manual service

| Field | Value |
|---|---|
| Type | Web Service |
| Root Directory | `backend` |
| Runtime | Python 3 |
| Build Command | `pip install -r requirements.txt` |
| Pre-Deploy Command | `alembic upgrade head` |
| Start Command | `./start.sh`  (or `uvicorn app.main:app --host 0.0.0.0 --port $PORT`) |
| Health Check Path | `/health` |

Environment variables:

```
DATABASE_URL=postgresql+psycopg://…?sslmode=require
SECRET_KEY=<generate: python3 -c "import secrets;print(secrets.token_urlsafe(48))">
AUTO_CREATE_SCHEMA=false
CORS_ORIGINS=https://<your-app>.vercel.app
```

`AUTO_CREATE_SCHEMA=false` is what makes Alembic the single owner of the schema. The
initial revision is idempotent, so it is also safe if a database already has the tables.

Verify the API:

```bash
curl https://<service>.onrender.com/health
# {"status":"SYSTEM READY","game":"CODEBREAKERS: NULL PROTOCOL","database":"configured"}
```

If the pre-deploy step fails, open the Render logs — the usual cause is a `postgres://`
URL that was not converted to `postgresql+psycopg://`.

---

## 4 · Vercel (web)

1. <https://vercel.com/new> → import the same repository.
2. **Root Directory** → `web` (important — the repo root is not a Next app).
3. Framework preset: **Next.js**. Build `npm run build`, install `npm install` (defaults).
4. Environment variable (Production + Preview):
   ```
   BACKEND_URL=https://<service>.onrender.com
   ```
5. **Deploy**.

`web/vercel.json` already adds `X-Content-Type-Options`, `Referrer-Policy` and
`X-Frame-Options`.

Now go back to Render and set `CORS_ORIGINS` to the final Vercel URL, then redeploy the API.

---

## 5 · First-run checklist (do these in order)

1. Open the Vercel URL → sign in as **`ADMIN` / `1337`**.
2. **Rotate the admin access code immediately** — Admin → Students → edit `ADMIN`.
   The demo code `1337` is public in this README and must not survive launch.
3. Admin → Students → create the real camp roster, or **CSV import**
   (columns: `id,name,email,team,code`).
4. Confirm the mission board shows 8 protocols and the leaderboard lists your students.
5. Submit a deliberately unsafe program in a mission (e.g. `import os`) → it must be
   blocked with a friendly error, not a stack trace.
6. Submit a correct solution → XP is awarded **once**; re-submitting does not double it.
7. Admin → Overview → send a broadcast, and confirm a logged-in student session receives
   it live (SSE, no refresh).
8. Toggle **Chaos mode** briefly, verify the student dashboard shows the anomaly strip,
   then turn it back off.

---

## 6 · Post-deploy operations

| Task | Where |
|---|---|
| Pause the whole game | Admin → Overview → *Game live* toggle |
| Chaos event | Admin → Overview → *Chaos mode* toggle |
| Broadcast to all players | Admin → Overview → announcement box → SEND |
| Enable/disable or reorder missions | Admin → Missions |
| Per-mission analytics + audit log | Admin → Analytics |
| Reset a student's progress | Admin → Students → reset action |

Database backups are handled by Neon's branching/PITR. To take a manual dump:

```bash
pg_dump "postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require" -Fc -f codebreakers-$(date +%F).dump
```

---

## 7 · Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `Error loading ASGI app. Could not import module "app.main"` | Render service is rooted at the repo root, but the app lives in `backend/app/main.py` | Set **Root Directory → `backend`**, or keep it empty and use `./backend/start.sh` as the start command |
| `Error loading ASGI app. Could not import module "app"` | Start command still says `app:app` on an older checkout | Use `app.main:app` or just `./start.sh` |
| Login works locally but 401 in production | `BACKEND_URL` wrong in Vercel | Point it at the Render URL (no trailing slash), redeploy |
| `502` on every `/api/*` call | API asleep or crashed | Check Render logs; free instances cold-start in ~30s |
| `Target database is not up to date` | pre-deploy step skipped | Run `alembic upgrade head` manually from a Render shell |
| `psycopg.OperationalError` on boot | URL uses `postgres://` | Rewrite as `postgresql+psycopg://` |
| CORS errors on SSE | `CORS_ORIGINS` missing the Vercel domain | Add it, redeploy the API |
| Editor blank on a school laptop | WebGL/Three.js blocked | The globe and Monaco degrade to CSS fallbacks; the game still runs |

---

## 8 · Alternative: one machine, no cloud

For a camp LAN or an offline classroom:

```bash
cd codebreakers/backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
AUTO_CREATE_SCHEMA=true SECRET_KEY=$(python3 -c "import secrets;print(secrets.token_urlsafe(48))") \
  uvicorn app.main:app --host 0.0.0.0 --port 8001 &

cd ../web && npm install && npm run build
BACKEND_URL=http://127.0.0.1:8001 npm run start   # serves on 0.0.0.0:3000
```

Students connect to `http://<teacher-machine-ip>:3000`. SQLite backs the data in
`backend/codebreakers.db`; copy that file to back it up.

---

## Environment variable reference

| Variable | Service | Required | Purpose |
|---|---|---|---|
| `BACKEND_URL` | web | yes | API base URL for the `/api/*` proxy |
| `DATABASE_URL` | API | yes (prod) | SQLAlchemy URL — `postgresql+psycopg://…` |
| `SECRET_KEY` | API | yes (prod) | JWT signing key |
| `AUTO_CREATE_SCHEMA` | API | no | `false` in production; `true` only for throwaway DBs |
| `CORS_ORIGINS` | API | yes | Comma-separated allowed origins (your Vercel domain) |

Copy `.env.example` in the repository root for a local template.
