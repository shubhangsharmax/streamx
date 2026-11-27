# StreamX

**StreamX v2.0** — A full-stack adaptive video streaming platform built with React 19, Vite 8, Express 5, Mongoose 9, and FFmpeg/HLS.

StreamX is an independently developed streaming platform featuring a modern browsing experience, custom HLS video player, viewer profiles with parental controls, and a complete content management system.

---

## What StreamX Does

StreamX delivers a complete video streaming experience:

- **Content Discovery** — Browse movies and series with genre, type, year filters, and full-text search
- **Adaptive Playback** — Custom HLS.js player with 360p/480p/720p ABR, manual quality selection, subtitles, resume, picture-in-picture, and keyboard shortcuts
- **Viewer Profiles** — Up to five profiles per account with individual maturity limits (G → TV-MA), PIN protection, preferred quality, and autoplay preferences
- **Parental Controls** — Server-enforced maturity filtering on catalogue queries, detail pages, and stream requests
- **Personalised Recommendations** — Content suggestions based on watch history, My List, and genre affinity
- **Content Management** — Admin dashboard for uploads, publishing, transcoding monitoring, and account administration
- **Watch Progress** — Automatic resume positions, watch history, and cross-device sync
- **Offline-Capable PWA** — Installable web app with offline shell, update notifications, and app shortcuts

---

## Key Features

| Area | Status | Description |
|------|--------|-------------|
| **Interface** | ✅ | Original brand identity, Day/Night/System themes, responsive layout, tokenised design system |
| **Homepage** | ✅ | Hero, trending, popular movies/series, top rated, genre rows, continue watching |
| **Catalogue** | ✅ | Browse with search, genre/type/year filters, sorting, pagination, genre index |
| **Details** | ✅ | Synopsis, cast, quality/subtitle metadata, related titles, resume, watchlist toggle |
| **Search** | ✅ | Type-ahead suggestions, server-side filters, sorting, clear empty states |
| **Player** | ✅ | HLS.js with 360p/480p/720p ABR, manual quality switch, subtitles, resume, PiP, keyboard shortcuts, QoE telemetry |
| **Authentication** | ✅ | Register → OTP → verify, login, refresh rotation, logout, password reset, JWT access tokens |
| **Viewer Profiles** | ✅ | Up to 5 profiles/account with maturity limits, PIN protection, quality preferences |
| **Parental Controls** | ✅ | Server-enforced maturity filtering on catalogue, details, and stream requests |
| **Recommendations** | ✅ | Personalised suggestions from watch history, My List, and genre affinity |
| **Admin** | ✅ | Dashboard, upload, video management, publish/retranscode, analytics, account management |
| **Video Pipeline** | ✅ | FFmpeg probe → 360/480/720p HLS ladder → master playlist → poster/thumbnail → local or Azure Blob |
| **Email** | ✅ | Azure Communication Services in production, console fallback in development |
| **Analytics** | ✅ | Playback/buffer/quality events aggregated into QoE metrics |
| **PWA** | ✅ | Offline-capable shell, install prompt, update toast, maskable icons, app shortcuts |
| **Security** | ✅ | Helmet, CORS allow-list, rate limits, Zod validation, NoSQL sanitiser, hashed OTPs/refresh tokens |
| **Tests** | ✅ | 63 backend + 19 frontend tests (Vitest + Supertest + Testing Library) |

---

## Technology Stack

### Frontend
- **React 19** — Component library
- **Vite 8** — Build tool and dev server
- **React Router 7** — Client-side routing
- **HLS.js** — Adaptive HLS playback engine
- **Axios** — HTTP client with silent token refresh
- **Vitest + Testing Library** — Unit and integration tests
- **oxlint** — Fast static analysis

### Backend
- **Express 5** — Web framework
- **Mongoose 9** — MongoDB ODM
- **FFmpeg** — Video transcoding to HLS (360p/480p/720p)
- **JWT** — Stateless access tokens + rotating refresh tokens
- **bcrypt** — Password hashing
- **Zod** — Request validation
- **Vitest + Supertest** — API integration tests

### Infrastructure
- **MongoDB** (local or Atlas) — Primary database
- **Azure Blob Storage** (optional) — Media asset storage
- **Azure Communication Services** (optional) — Transactional email for OTP
- **FFmpeg** (bundled or system) — Video transcoding

---

## Project Architecture

```
StreamX/
├── client/                 React 19 + Vite 8 SPA
│   ├── src/
│   │   ├── components/     UI components (Navbar, Hero, VideoCard, VideoPlayer, ThemeToggle, etc.)
│   │   ├── context/        AuthContext, ProfileContext, ThemeContext, ToastContext
│   │   ├── layouts/        MainLayout, AdminLayout
│   │   ├── pages/          Home, Browse, Genres, Search, Details, Watch, Auth, Profile, Admin
│   │   ├── styles/         tokens.css + 17 ordered CSS modules (Day/Night themes)
│   │   ├── hooks/          useApi, useGenreRows, useWatchlistToggle
│   │   ├── lib/            axios client, formatting, media helpers
│   │   └── test/           Vitest + Testing Library specs
│   ├── public/             PWA manifest, service worker, icons
│   └── dist/               Production build output
│
├── server/                 Express 5 + Mongoose 9 API
│   ├── src/
│   │   ├── config/         Environment validation, MongoDB connection
│   │   ├── controllers/    Route handlers (auth, video, stream, admin, etc.)
│   │   ├── middleware/     Auth, validation, uploads, rate limits, sanitiser
│   │   ├── models/         Mongoose schemas (User, Video, Otp, WatchHistory, QoeEvent)
│   │   ├── routes/         REST route definitions
│   │   ├── services/       Business logic (auth, email, storage, transcode, analytics)
│   │   ├── scripts/        Seed, pipeline verification, syntax check
│   │   ├── utils/          Helpers (tokens, pagination, maturity, slug)
│   │   └── validators/     Zod schemas
│   ├── tests/              API integration and unit specs
│   └── uploads/            Generated media (git-ignored)
│
├── docs/                   Technical documentation
├── tools/                  Local tooling (FFmpeg binaries are git-ignored)
├── SECURITY.md             Security practices and pre-publish scan
└── .gitattributes          Cross-platform line-ending rules
```

### Request Flow

```
┌─────────────┐     HTTPS      ┌─────────────┐     MongoDB      ┌─────────────┐
│   Browser   │ ─────────────► │  Express 5  │ ───────────────► │  MongoDB    │
│  (React 19) │ ◄───────────── │   (API)     │ ◄─────────────── │  (Mongoose) │
└─────────────┘   JSON/Stream  └─────────────┘                  └─────────────┘
       │                                            │
       │ HLS Segments (.ts, .m3u8)                  │
       ▼                                            ▼
┌─────────────┐                              ┌─────────────┐
│  HLS.js     │                              │  FFmpeg     │
│  Player     │                              │  Transcode  │
└─────────────┘                              └─────────────┘
```

---

## Quick Start

### Prerequisites
- Node.js 20+
- MongoDB (local or Atlas cluster)
- FFmpeg (bundled in `tools/ffmpeg` or system-installed)

### Installation

```powershell
# 1. Install dependencies
cd server; npm install; cd ..
cd client; npm install; cd ..

# 2. Configure the API
Copy-Item server\.env.example server\.env
# Edit server/.env and set:
#   MONGODB_URI=your_atlas_connection_string
#   JWT_ACCESS_SECRET=secure_random_string
#   JWT_REFRESH_SECRET=different_secure_random_string

# 3. FFmpeg (bundled in tools/ffmpeg/bin/ffmpeg.exe, or install system-wide)
# The server auto-detects tools/ffmpeg/bin/ffmpeg.exe

# 4. Seed the catalogue (generates real demo HLS streams with FFmpeg)
cd server; npm run seed; cd ..

# 5. Run the API
cd server; npm run dev        # http://localhost:5000

# 6. Run the web client
cd client; npm run dev        # http://localhost:5173
```

### Fastest Way to Try (No MongoDB Atlas Required)

```powershell
cd server; npm run dev:local; cd ..   # In-memory MongoDB + seeded catalogue + real FFmpeg HLS
cd client; npm run dev                 # http://localhost:5173
```

`dev:local` starts a disposable in-memory MongoDB, seeds 8 demo titles with real FFmpeg-generated 360p/480p/720p HLS streams, and boots the API on `http://localhost:5000`. Data disappears when stopped; encoded media is reused on next start.

### Development Accounts (seeded by default)

| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@streamx.dev` | `StreamX@2026` |
| Viewer | `demo@streamx.dev` | `Demo@2026` |

> **Important**: Change these in `server/.env` before any production deployment.

---

## Running the Tests

```powershell
# Server (unit + integration + transcode test)
cd server; npm test

# Client (unit + component tests)
cd client; npm test
```

**Expected Results:**
- Server: 63 tests pass (4 test files)
- Client: 19 tests pass (3 test files)

---

## Building for Production

```powershell
cd client; npm run build
# Output: client/dist/ (served by any static file server or CDN)
```

---

## Documentation

| Document | Purpose |
|----------|---------|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Request flow, auth flow, streaming pipeline |
| [docs/API.md](docs/API.md) | Complete REST API reference |
| [docs/INSTALLATION.md](docs/INSTALLATION.md) | Step-by-step Windows 11 setup |
| [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md) | Every environment variable explained |
| [docs/MONGODB.md](docs/MONGODB.md) | Atlas setup, IP allow-list, connection string pitfalls |
| [docs/AZURE.md](docs/AZURE.md) | Blob Storage + Communication Services setup |
| [docs/FFMPEG.md](docs/FFMPEG.md) | FFmpeg install, ladder, verification, troubleshooting |
| [docs/DATABASE.md](docs/DATABASE.md) | Mongoose schemas and indexes |
| [docs/TESTING.md](docs/TESTING.md) | Test strategy and how to run it |
| [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | Common errors and fixes |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Production deployment guidance |
| [docs/CHANGELOG.md](docs/CHANGELOG.md) | Version history |
| [SECURITY.md](SECURITY.md) | Credential handling, pre-publish scan, rotation policy |

---

## Security Highlights

- **Access tokens** live in memory only; refresh token is an `httpOnly`, `SameSite=Lax` cookie scoped to `/api/auth`, stored hashed in MongoDB
- **Refresh tokens rotate** on use — replaying an old cookie revokes the session
- **OTPs** are hashed, single-use, attempt-limited (5), expire after 10 minutes
- **Passwords** use bcrypt (cost 10, configurable)
- **Uploads** restricted by extension **and** MIME type, capped by `UPLOAD_MAX_BYTES`
- **All requests** validated with Zod, sanitised against NoSQL operator injection
- **Rate limits:** global 600/15 min, auth 30/15 min, login 10/15 min, OTP 8/10 min
- **server/.env** is git-ignored; only `server/.env.example` is committed
- **Helmet** with HSTS and Referrer-Policy in production
- **Permissions-Policy** header removes camera/microphone/geolocation/interest-cohort

See [SECURITY.md](SECURITY.md) for the pre-publish scan procedure and credential-rotation policy.

---

## Streaming Specification

- **Maximum Resolution:** 720p (hard-coded ceiling — no 1080p/2K/4K)
- **Supported Ladder:** 360p / 480p / 720p (adaptive HLS)
- **Segment Duration:** 6 seconds (configurable)
- **Codecs:** H.264 / AAC
- **Container:** MPEG-TS segments, M3U8 playlists
- **Subtitles:** WebVTT
- **DRM:** Not implemented

---

## Known Limitations

- **Single transcoding worker** — processes one job at a time (no parallel encodes)
- **In-process queue** — transcoding stops if API restarts (use BullMQ + Redis for production)
- **No DRM** — content is not encrypted
- **No live streaming** — VOD only
- **No CDN integration** — media served directly from API or Azure Blob
- **Windows-first development** — paths and FFmpeg resolution tested on Windows 11

---

## Future Improvements

- BullMQ + Redis worker pool for parallel transcoding
- CDN integration (Cloudflare, Azure CDN)
- Webhook support for transcoding completion
- Multi-language subtitle management UI
- Series/season/episode metadata and auto-play next episode
- Content recommendation engine (collaborative filtering)
- Admin audit logging
- Prometheus/Grafana metrics export

---

## Version Information

| Version | Date | Description |
|---------|------|-------------|
| **v2.0** | 2026-11-27 | Profiles, parental controls, advanced player, admin accounts, PWA, security hardening |
| **v1.0** | 2026-11-24 | Initial complete release — adaptive streaming, auth, admin, analytics |
| **v0.1.0** | 2026-11-20 | Pre-v1.0 scaffold |

See [docs/CHANGELOG.md](docs/CHANGELOG.md) for detailed version history.

---

## Author

**Shubhang Sharma**  
GitHub: [@shubhangsharmax](https://github.com/shubhangsharmax)

---

## License

MIT — See [LICENSE](LICENSE) for details.