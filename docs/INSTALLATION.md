# Installation (Windows 11)

This guide takes you from a fresh clone to a running StreamX instance on
Windows 11 with PowerShell. No Docker is required.

---

## 1. Prerequisites

| Tool | Minimum | Check |
| --- | --- | --- |
| Node.js | 20 LTS (tested on 26.x) | `node -v` |
| npm | 10+ | `npm -v` |
| Git | any recent | `git --version` |
| MongoDB | Atlas (free M0 tier is fine) or local 6+ | `mongosh --version` |
| FFmpeg | 6+ (9.1 recommended) | `ffmpeg -version` |

FFmpeg is **not** installed system-wide in this workspace — a CPU-only build
lives in `tools\ffmpeg\bin`. The server resolves it automatically (see
`docs/FFMPEG.md`).

---

## 2. Install dependencies

```powershell
cd D:\streamx\StreamX\server
npm install

cd ..\client
npm install
```

---

## 3. Configure the environment

```powershell
Copy-Item server\.env.example server\.env
```

Edit `server\.env` and set at minimum:

```dotenv
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/streamx?retryWrites=true&w=majority
JWT_ACCESS_SECRET=<48+ random hex characters>
JWT_REFRESH_SECRET=<a different 48+ random hex characters>
```

Generate secrets with:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

> The existing `server\.env` in this workspace contains a real Atlas URI. It is
> **never** overwritten by the setup scripts and it is git-ignored.

**Do not forget the Atlas IP allow-list** — see `docs/MONGODB.md`. Without it
the API starts but `/api/health` reports `503` and the database queries time
out.

---

## 4. Seed the catalogue

```powershell
cd server
npm run seed
```

What the seed does:

1. Creates the admin and demo users (passwords from `ADMIN_EMAIL` /
   `ADMIN_PASSWORD`, default `admin@streamx.dev` / `StreamX@2026`).
2. Inserts eight titles with real metadata and artwork.
3. Generates a short branded demo clip for every title with FFmpeg's `lavfi`
   filters, then transcodes it through the **real** HLS pipeline
   (360p/480p/720p + master playlist + poster + thumbnail).

Useful flags:

```powershell
npm run seed -- --skip-media    # metadata only (fast, no FFmpeg work)
npm run seed -- --force-media   # re-encode even if playlists already exist
```

---

## 4a. Zero-configuration alternative (no Atlas)

If you do not have a MongoDB cluster available yet, StreamX can start its own
in-memory database, seed it and boot the API in one command:

```powershell
cd server
npm run dev:local
```

What it does:

1. starts an in-memory MongoDB (`mongodb-memory-server`),
2. seeds the users, the eight titles and the real FFmpeg demo media,
3. starts the API on <http://localhost:5000> against that database.

The data lives in memory and disappears when the process stops (the generated
media files stay on disk and are reused). Add `-- --skip-media` to skip the
FFmpeg work while you are still wiring things up.

Use this mode for UI work and demos; use `npm run seed` + `npm run dev` with a
real cluster for anything that must persist.

---

## 5. Run the application

Two terminals:

```powershell
# Terminal 1 — API
cd server
npm run dev        # http://localhost:5000
```

```powershell
# Terminal 2 — web client
cd client
npm run dev        # http://localhost:5173
```

Vite proxies `/api` and `/media` to `http://localhost:5000`, so the browser
stays on one origin and the refresh cookie works without CORS exceptions.

### Verify the installation

```powershell
curl.exe -s http://localhost:5000/api/health
curl.exe -s http://localhost:5000/api/videos | Select-Object -First 1
```

Expected: `"status":"ok"`, `"database":{"status":"connected"}` and a JSON
catalogue payload.

---

## 6. First sign-in

1. Open <http://localhost:5173>.
2. Go to **Sign in** → use the seeded admin account
   (`admin@streamx.dev` / `StreamX@2026`) to reach the admin dashboard, or
   `demo@streamx.dev` / `Demo@2026` for the normal experience.
3. Registering a new account sends a 6-digit OTP. Without Azure Email
   configured the code is printed in the API console and written to
   `server/tmp/dev-emails.log`.

---

## 7. Optional: Azure services

See `docs/AZURE.md`. The application runs fully without Azure; enabling it only
changes where media is stored and how OTP mail is delivered.

---

## 8. Troubleshooting

See `docs/TROUBLESHOOTING.md`. The three most common first-run issues:

| Symptom | Cause | Fix |
| --- | --- | --- |
| `/api/health` returns 503 | Atlas IP not allow-listed | Add your public IP in Atlas |
| `VIDEO_NOT_READY` when playing | Transcode still running or failed | Check the admin dashboard processing status, then re-transcode |
| OTP never arrives | No Azure Email configured | Read `server/tmp/dev-emails.log` or the API console |
