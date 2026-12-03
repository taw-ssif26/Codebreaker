# Push this to GitHub (for the Render/Vercel autodeploy)

I can't reach your GitHub account directly, so here are the exact commands. Run
them from the folder you unzipped (the one containing `README.md`, `backend/`,
`web/`, `render.yaml`).

```bash
# 0) From the unzipped project root
cd codebreakers-null-protocol

# 1) Make sure secrets are not committed
cat .gitignore          # node_modules/, .next/, .venv/, *.db, .env  → all ignored

# 2) Create the repo locally
git init -b main
git add .
git commit -m "CODEBREAKERS: NULL PROTOCOL — full stack (Next.js 15 + FastAPI + Postgres)"

# 3) Create an empty repo on github.com (no README, no .gitignore), then:
git remote add origin https://github.com/<YOUR-USER>/<YOUR-REPO>.git
git push -u origin main
```

## Then fix Render (this is the actual deploy failure)

Your log shows:

```
==> Running 'alembic upgrade head && uvicorn app.main:app ...'
ERROR: Error loading ASGI app. Could not import module "app.main".
```

The migration ran, so the database is fine. The app simply wasn't importable from
where Render started it. In the new layout the app lives at **`backend/app/main.py`**,
and `backend/start.sh` boots it from the right place with a readable preflight.

In the Render dashboard → your service → **Settings**:

| Setting | Set it to |
|---|---|
| **Root Directory** | `backend` |
| **Build Command** | `pip install -r requirements.txt` |
| **Pre-Deploy Command** | *(leave empty — `start.sh` runs Alembic)* |
| **Start Command** | `./start.sh` |
| **Health Check Path** | `/health` |

Environment (same values you already have, plus one):

```
DATABASE_URL=postgresql+psycopg://…?sslmode=require
SECRET_KEY=<any long random string>
AUTO_CREATE_SCHEMA=false
CORS_ORIGINS=https://<your-app>.vercel.app
PYTHON_VERSION=3.12.6
```

Click **Manual Deploy → Clear build cache & deploy**. You should see:

```
==> CODEBREAKERS API boot
==> cwd: /opt/render/project/src/backend
==> alembic upgrade head
INFO  [alembic.runtime.migration] Context impl PostgresqlImpl.
==> uvicorn app.main:app on port 10000
INFO:     Application startup complete.
```

`curl https://<service>.onrender.com/health` →
`{"status":"SYSTEM READY", ...}`

### If you'd rather not change Root Directory

Leave Root Directory empty and use:

```
Start Command: ./backend/start.sh
```

`start.sh` detects it is running from the repository root, `cd`s into `backend/`
itself, and says so in the log.

### Equivalent start commands (all three work now)

```
./start.sh
uvicorn app.main:app --host 0.0.0.0 --port $PORT
uvicorn app:app      --host 0.0.0.0 --port $PORT   # compatibility shim
```

## Vercel

Root Directory **`web`**, framework Next.js, env `BACKEND_URL=https://<service>.onrender.com`.
After the Vercel domain exists, put it in Render's `CORS_ORIGINS` and redeploy the API.

## Verify the deploy end to end

```bash
BASE=https://<service>.onrender.com

curl -s $BASE/health
curl -s -X POST $BASE/api/auth/login -H 'Content-Type: application/json' \
     -d '{"id":"ADMIN","code":"1337"}' | head -c 80     # token issued
```

Then open the Vercel URL, log in as `ADMIN` / `1337`, and **rotate that access code
immediately** (Admin → Students).
