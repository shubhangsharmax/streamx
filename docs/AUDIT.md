# Repository audit & v1.0 delivery report

Audit date: **24 November 2026** · Target: `D:\streamx\StreamX`

---

## 1. State of the repository before v1.0

The project existed as a thin scaffold. Everything below was verified by reading
the source, not by assumption.

### 1.1 Client (`client/`)

| File | Finding |
| --- | --- |
| `src/App.jsx` | A single component rendering a hard-coded array of four videos. No routing, no API client, no auth, no player. |
| `src/App.css` | ~150 lines of a mobile-first layout with no design system, no responsive grid and no dark/light theming. |
| `src/main.jsx` | Minimal Vite bootstrap. |
| `src/assets/` | Default Vite logos/react.svg — unused leftovers. |
| `package.json` | React 19 + Vite 8 only. No router, no axios, no HLS player, no test tooling. |
| `vite.config.js` | No dev proxy, so the browser would have to talk to `localhost:5000` cross-origin. |

### 1.2 Server (`server/`)

| File | Finding |
| --- | --- |
| `src/index.js` | Express app with an awkward inline `import mongoose from "mongoose"` used only to answer `/api/health`. No DB connection management, no error handling, no graceful shutdown. |
| `src/config/db.js` | `mongoose.connect()` to a hard-coded URI with no timeout, no error handling and no retry. |
| `src/routes/video.routes.js` + `src/controllers/videoController.js` | Served an in-memory array of four videos. No MongoDB models, no pagination, no filters, no admin surface, no streaming. |
| `package.json` | Express + Mongoose + dotenv only. No auth, validation, uploads, security or test dependencies. |
| `.env` | Contained a **malformed** Atlas connection string (an unescaped `@` inside the password produced two `@` characters) and no JWT secrets. |

### 1.3 Conclusion of the audit

The original repository could not satisfy any of the v1.0 requirements: there
was no database schema, no authentication, no HLS pipeline, no admin tooling,
no tests and no documentation. The React stack, Express stack and the overall
project layout were sound, so they were **kept and extended** rather than
replaced — no new project was scaffolded.

---

## 2. What v1.0 changed

### 2.1 Backend

| Area | Delivered |
| --- | --- |
| Configuration | `src/config/env.js` validates the environment, refuses to boot in production without JWT secrets and supports `MONGO_URI`/`MONGODB_URI`. |
| Database | `src/config/db.js` normalises malformed Atlas URIs, sets IPv4-first DNS, sanitises error messages and retries in the background. |
| Models | `User`, `Video`, `Otp`, `WatchHistory`, `QoeEvent` with validation, indexes and virtuals. |
| Authentication | Register → OTP → verify, login, refresh rotation, logout, forgot/reset password, profile update, access + refresh JWTs, hashed refresh tokens, httpOnly cookie. |
| Authorisation | `optionalAuth`, `requireAuth`, `requireAdmin` middleware; admin routes are role-gated. |
| Catalogue | List/search/filter/sort/paginate, featured, trending, recent, genres, related, detail with resume position and view counting. |
| Streaming | Manifest endpoint, master playlist, per-rendition playlists/segments, subtitles, authorised downloads, `409 VIDEO_NOT_READY` gating. |
| Transcoding | FFprobe inspection, 360/480/720p HLS ladder, master playlist, poster/thumbnail extraction, single-concurrency queue with progress reporting. |
| Storage | Local filesystem and Azure Blob Storage behind one abstraction with traversal protection and cleanup helpers. |
| Email | Azure Communication Services with a development console/file fallback. |
| Analytics | QoE event ingestion plus aggregated dashboard metrics (plays, completion, buffering, quality distribution, most watched, errors). |
| Admin | Dashboard, video list, upload, metadata create/update/delete, publish, retranscode, upload diagnostics. |
| Security | Helmet, CORS allow-list, compression, rate limits, Zod validation, NoSQL sanitiser, upload extension+MIME filtering, path-traversal guards, centralised error envelope. |
| Tooling | Seed script (real FFmpeg demo media), syntax checker, pipeline verification script, 46 automated tests. |

### 2.2 Frontend

| Area | Delivered |
| --- | --- |
| Routing | React Router v7 with public, protected and admin-only routes, 404 and 403 pages. |
| Layout | `MainLayout` (Navbar/Footer) and `AdminLayout` with responsive design system in `index.css`. |
| API layer | Axios instance with in-memory access token, silent refresh on 401, single-flight refresh promise, typed error helpers. |
| Pages | Home, Browse, Search, Details, Watch, Login, Register, Verify OTP, Forgot/Reset password, Profile, My List, History, Admin dashboard/videos/upload/analytics, Changelog, Forbidden, Not Found. |
| Player | Custom HLS.js player: adaptive bitrate, manual 360/480/720p switch, subtitle tracks, resume, fullscreen, keyboard shortcuts, buffering/error states, QoE telemetry. |
| State | `AuthContext` (session restore via refresh cookie) and `ToastContext` for feedback. |
| Tooling | 19 automated tests, oxlint clean, production build verified. |

### 2.3 Removed

| Removed | Reason |
| --- | --- |
| `server/src/controllers/videoController.js` | Legacy in-memory implementation, superseded by `video.controller.js`. |
| `server/src/routes/videoRoutes.js` | Legacy routes, superseded by `video.routes.js`. |
| `client/src/App.css`, `client/src/assets/*` | Unused Vite boilerplate replaced by `index.css`. |

Nothing else was deleted: every pre-existing file that still had a purpose was
preserved and extended.

---

## 3. Verification performed

| Check | Command | Result |
| --- | --- | --- |
| Server syntax | `npm run check` | ✅ all modules parse |
| Backend tests | `npm test` | ✅ 46 passed (unit + HTTP integration against an in-memory MongoDB) |
| Frontend tests | `npm test` | ✅ 19 passed |
| Frontend lint | `npx oxlint src --quiet` | ✅ clean |
| Frontend build | `npm run build` | ✅ 120 modules, hls.js split into its own chunk |
| API smoke test | `GET /`, `/api/health`, `/api/videos` | ✅ 200 / 503-degraded / handled DB error (no crash) |
| FFmpeg pipeline | `node src/scripts/verify-pipeline.js` | ✅ real 720p source → 360/480/720p HLS + master playlist + poster + thumbnail |
| Atlas connectivity | `connectDB()` | ⚠️ blocked by the Atlas IP allow-list until this machine's public IP is added |

### FFmpeg pipeline proof

```
[transcode] pipeline-check-… -> 360p
[transcode] pipeline-check-… -> 480p
[transcode] pipeline-check-… -> 720p
master.m3u8:
  #EXT-X-STREAM-INF:BANDWIDTH=3200000,RESOLUTION=1280x720,NAME="720p"
  #EXT-X-STREAM-INF:BANDWIDTH=1650000,RESOLUTION=854x480,NAME="480p"
  #EXT-X-STREAM-INF:BANDWIDTH=950000,RESOLUTION=640x360,NAME="360p"
poster.jpg ✓   thumbnail.jpg ✓   16 generated files
```

---

## 4. Known limitations (deliberate, documented)

1. **Transcoding queue is in-process.** Jobs are not persisted across restarts;
   a failed encode is recorded on the video document and can be re-queued from
   the admin dashboard. A production deployment would move the queue to BullMQ
   or a containerised worker.
2. **Azure integrations are implemented but not verified against live Azure
   tenants** — no credentials were available. Both code paths are guarded by
   environment checks and fail loudly rather than silently.
3. **The catalogue artwork points at Unsplash URLs**, so the UI needs internet
   access for posters; the HLS media itself is local.
4. **Refresh token reuse detection** revokes all sessions for the account —
   intentional, but worth noting for multi-device users.
5. **Single-node assumptions**: rate limiting and the transcode queue are
   in-memory, so a multi-instance deployment needs a shared store.

---

## 5. Outstanding environment action

The only blocker to a fully seeded, live catalogue is the Atlas network
allow-list. Add the machine's public IP (find it with
`curl.exe -s https://api.ipify.org`) to **Network Access** in the Atlas
project that owns the cluster, then:

```powershell
cd server
npm run seed
npm run dev
```

`docs/MONGODB.md` contains the exact steps and a troubleshooting table.
