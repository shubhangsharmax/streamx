# StreamX

**StreamX v1.0** — a Netflix-style adaptive video streaming platform built with
React + Vite, Express + Mongoose, FFmpeg/HLS and optional Azure services.

Everything in this repository runs locally on Windows 11 with Node.js, a MongoDB
cluster and CPU-only FFmpeg. No Docker, no paid services and no mock data: the
catalogue, authentication, watchlists, history, analytics and transcoding all
work against real APIs and a real database.

---

## What works today

| Area | Status | Notes |
| --- | --- | --- |
| Homepage | ✅ | Hero, featured row, trending, top 10, continue watching, genres |
| Catalogue | ✅ | Browse with search, genre/type/year filters, sorting and pagination |
| Details | ✅ | Synopsis, cast, related titles, resume position, watchlist toggle |
| Player | ✅ | HLS.js with 360p/480p/720p ABR, manual quality switch, subtitles, resume, QoE telemetry |
| Authentication | ✅ | Register → OTP → verify, login, refresh rotation, logout, password reset, JWT access tokens |
| User area | ✅ | Profile, My List, watch history with resume positions |
| Admin | ✅ | Dashboard, upload, video management, publish/retranscode, analytics |
| Video pipeline | ✅ | FFmpeg probe → 360/480/720p HLS ladder → master playlist → poster/thumbnail → local or Azure Blob |
| Email | ✅ | Azure Communication Services in production, console fallback in development |
| Analytics | ✅ | Playback/buffer/quality events aggregated into QoE metrics |
| Security | ✅ | Helmet, CORS allow-list, rate limits, Zod validation, NoSQL sanitiser, hashed OTPs and refresh tokens |
| Tests | ✅ | 51 backend tests (Vitest + Supertest + in-memory MongoDB + a real FFmpeg transcode test) and 19 frontend tests (Vitest + Testing Library) |

---

## Quick start

```powershell
# 1. Install dependencies
cd server; npm install; cd ..
cd client; npm install; cd ..

# 2. Configure the API
Copy-Item server\.env.example server\.env      # then edit MONGO_URI + JWT secrets

# 3. FFmpeg (bundled download already in tools\ffmpeg, or install it yourself)
#    The server resolves tools\ffmpeg\bin\ffmpeg.exe automatically.

# 4. Seed the catalogue (creates real demo HLS streams with FFmpeg)
cd server; npm run seed; cd ..

# 5. Run the API
cd server; npm run dev        # http://localhost:5000

# 6. Run the web client
cd client; npm run dev        # http://localhost:5173
```

Development seed accounts (change them in `server/.env`):

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@streamx.dev` | `StreamX@2026` |
| Viewer | `demo@streamx.dev` | `Demo@2026` |

### Fastest way to try it (no MongoDB Atlas required)

```powershell
cd server; npm run dev:local; cd ..   # in-memory MongoDB + seeded catalogue + API
cd client; npm run dev                 # http://localhost:5173
```

`dev:local` starts a disposable in-memory MongoDB, generates the eight demo
titles with FFmpeg (real 360p/480p/720p HLS) and boots the API on
`http://localhost:5000`. The data disappears when you stop the process; the
encoded media is reused on the next start.

---

## Repository layout

```
StreamX/
├── client/                 React 19 + Vite 8 single-page app
│   ├── src/components/     Navbar, Hero, VideoCard/Row, VideoPlayer, icons, states
│   ├── src/context/        AuthContext (in-memory access token), ToastContext
│   ├── src/layouts/        MainLayout, AdminLayout
│   ├── src/lib/            axios client with silent refresh, formatting, media URL helpers
│   ├── src/pages/          Home, Browse, Search, Details, Watch, auth, profile, admin
│   └── src/test/           Vitest + Testing Library specs
├── server/                 Express 5 + Mongoose 9 API
│   ├── src/config/         env validation, Mongo connection helpers
│   ├── src/controllers/    auth, video, stream, watchlist, history, admin, analytics, health
│   ├── src/middleware/     auth, validation, uploads, rate limits, sanitiser, errors
│   ├── src/models/         User, Video, Otp, WatchHistory, QoeEvent
│   ├── src/routes/         REST route definitions
│   ├── src/services/       auth, OTP, email, storage, transcode, queue, analytics
│   ├── src/scripts/        seed + pipeline verification + syntax check
│   └── tests/              API integration and unit specs
├── docs/                   Installation, environment, API, schema, operations …
├── tools/                  Local tooling notes (FFmpeg binaries are git-ignored)
├── SECURITY.md             Credential handling, pre-publish scan, rotation policy
└── .gitattributes          Cross-platform line-ending rules
```

---

## Documentation

| Document | Purpose |
| --- | --- |
| [docs/AUDIT.md](docs/AUDIT.md) | Audit of the original repository and what changed in v1.0 |
| [docs/INSTALLATION.md](docs/INSTALLATION.md) | Step-by-step setup for Windows 11 |
| [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md) | Every environment variable explained |
| [docs/MONGODB.md](docs/MONGODB.md) | Atlas setup, IP allow-list, connection-string pitfalls |
| [docs/AZURE.md](docs/AZURE.md) | Blob Storage + Communication Services Email setup |
| [docs/FFMPEG.md](docs/FFMPEG.md) | FFmpeg install, ladder, verification, troubleshooting |
| [docs/API.md](docs/API.md) | Complete REST API reference |
| [docs/DATABASE.md](docs/DATABASE.md) | Mongoose schemas and indexes |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Request flow, auth flow, streaming pipeline |
| [docs/TESTING.md](docs/TESTING.md) | Test strategy and how to run it |
| [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | Common errors and fixes |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Production deployment guidance |
| [docs/CHANGELOG.md](docs/CHANGELOG.md) | Version history |
| [SECURITY.md](SECURITY.md) | What must never be committed, how to scan before pushing, what to do if a secret leaks |

---

## Scripts

### `server/`

| Command | Description |
| --- | --- |
| `npm run dev` | Start the API with nodemon |
| `npm run dev:local` | Start an in-memory MongoDB, seed it (real FFmpeg demo media) and boot the API — no Atlas needed |
| `npm start` | Start the API in production mode |
| `npm run seed` | Seed users + catalogue + demo HLS media (`-- --skip-media`, `-- --force-media`) |
| `npm test` | Run the Vitest suite (unit + API integration + FFmpeg transcode test) |
| `npm run test:watch` | Watch mode |
| `npm run check` | Parse every server module to catch syntax errors |

### `client/`

| Command | Description |
| --- | --- |
| `npm run dev` | Vite dev server on port 5173 (proxies `/api` and `/media`) |
| `npm run build` | Production build into `client/dist` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | oxlint static analysis |
| `npm test` | Vitest + Testing Library suite |

---

## Security notes

- Access tokens live in memory only; the refresh token is an `httpOnly`,
  `SameSite=Lax` cookie scoped to `/api/auth` and stored hashed in MongoDB.
- Refresh tokens rotate on use — replaying an old cookie revokes the session.
- OTPs are hashed, single-use, attempt-limited and expire after 10 minutes.
- Passwords are hashed with bcrypt (cost 10, configurable).
- Uploads are restricted by extension **and** MIME type and capped by
  `UPLOAD_MAX_BYTES`.
- All request bodies/queries are validated with Zod and sanitised against
  NoSQL operator injection.
- Rate limits: global 600/15 min, auth 30/15 min, login 10/15 min, OTP 8/10 min.
- `server/.env` is git-ignored; only `server/.env.example` is committed.
- See [SECURITY.md](SECURITY.md) for the pre-publish scan procedure and the
  credential-rotation policy.

---

## License

MIT
