# Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│ Browser (React 19 + Vite 8)                                         │
│  Pages ─ AuthContext ─ axios client (in-memory access token)        │
│  VideoPlayer (hls.js) ───────────────────────────────┐               │
└──────────────────────────────────────────────────────┼───────────────┘
                 │  /api (JSON)   /media (static art)  │  HLS requests
┌────────────────▼──────────────────────────────────────▼───────────────┐
│ Express 5 API                                                        │
│  helmet · cors · compression · cookieParser · rate limits           │
│  routes → auth/admin middleware → zod validation → controllers       │
│  controllers → services (auth, otp, email, storage, transcode, …)   │
│  models → Mongoose 9 → MongoDB                                      │
└───────┬──────────────────────┬───────────────────────────┬───────────┘
        │                      │                           │
   MongoDB Atlas          FFmpeg (CPU)              Azure Blob / ACS Email
   (catalogue, users,     (HLS ladder, posters)      (optional)
    history, QoE)
```

---

## Request pipeline

1. **Security layer** — `helmet` sets defensive headers, `cors` validates the
   origin against `CLIENT_URL`, `compression` shrinks responses, the global
   rate limiter applies to `/api`.
2. **Body parsing** — JSON/urlencoded (2 MB limit) and cookie parsing.
3. **Sanitisation** — `mongoSanitize` strips `$`-prefixed keys so a payload
   cannot inject MongoDB operators.
4. **Routing** — one router per domain (`auth`, `videos`, `watchlist`,
   `history`, `stream`, `admin`, `analytics`).
5. **Middleware** — `optionalAuth`/`requireAuth`/`requireAdmin`, then Zod
   validation of body/query/params. Validated data is exposed on
   `req.validated` (Express 5 query objects are read-only).
6. **Controller** — thin HTTP layer; business logic lives in services.
7. **Error handling** — `asyncHandler` funnels rejected promises into one
   central handler that maps `ApiError`, Zod, Mongoose and Multer failures onto
   a consistent envelope.

---

## Authentication flow

```
register ──► create user (unverified) ──► generate OTP ──► hash + store
     │                                                   │
     │                                        Azure Email or console log
     ▼                                                   ▼
verify-otp ──► compare hash ──► mark verified ──► issueSession()
                                                        │
                                  ┌─────────────────────┴─────────────────────┐
                                  ▼                                           ▼
                        access token (JWT, 15m)                 refresh token (JWT, 7d)
                        returned in the JSON body                stored as httpOnly cookie
                                                                     hashed in MongoDB
```

- The **access token never touches storage** — the client keeps it in a module
  variable (memory only).
- The **refresh token** is returned only as an `httpOnly` cookie scoped to
  `/api/auth`; the database stores its SHA-256 hash.
- Every refresh **rotates** the token. Replaying a consumed cookie clears all
  sessions for that account (`REFRESH_REVOKED`).
- The axios response interceptor calls `/api/auth/refresh` once on a `401` and
  replays the original request; concurrent 401s share a single refresh promise.

---

## Catalogue flow

`Video` documents are the single source of truth. Public queries are filtered
by `published: true`; admins may pass `includeUnpublished=true` or use an admin
token. Listing supports search (regex over title/description/genre/tags),
genre/type/year filters, six sort modes and pagination.

Detail requests additionally:

- increment `views` asynchronously (never blocks the response),
- look up the viewer's `WatchHistory` row to return a `resume` position,
- load up to 8 related titles from the same genre.

---

## Streaming flow

```
upload (admin) ──► multer writes server/uploads/tmp/*.mp4
                      │
                      ▼
              create Video (processingStatus: pending)
                      │
                      ▼
              enqueueTranscode(videoId)        ← single-concurrency queue
                      │
                      ▼
   ffprobe ──► choose renditions ──► ffmpeg per rendition (360/480/720p)
                      │                            │
                      │                            └──► poster.jpg, thumbnail.jpg
                      ▼
              master.m3u8 + per-rendition playlists/segments
                      │
                      ▼
        local storage  OR  upload tree to Azure Blob Storage
                      │
                      ▼
        Video.processingStatus = ready, published = true (admin action)
```

Serving:

- `GET /api/stream/:id` returns a JSON manifest with absolute URLs.
- `GET /api/stream/:id/master.m3u8` streams the master playlist.
- `GET /api/stream/:id/:quality/:file` streams rendition playlists/segments
  with correct MIME types and cache headers (`max-age=30` for playlists,
  one year immutable for segments).
- Path traversal is impossible: the quality segment must match
  `[A-Za-z0-9_-]+`, the file must match a strict allow-list, and
  `resolveMediaPath()` verifies the resolved path stays inside the video
  folder.

---

## Storage abstraction

`server/src/services/storage.service.js` exposes one API for both providers:

| Operation | Local | Azure |
| --- | --- | --- |
| `ensureStorage()` | creates `uploads/{media,public,originals,tmp}` | no-op |
| `publishPublicAsset()` | copies into `uploads/public/<id>` | uploads a blob, returns its URL |
| `uploadHlsDirectory()` | n/a (files stay local) | uploads the whole HLS tree, returns the blob base URL |
| `resolveMediaPath()` | resolves + validates the path | n/a |
| `removeVideoStorage()` | deletes the local folders | deletes blobs with the `media/<id>/` prefix |

`MEDIA_STORAGE_PROVIDER=azure` switches the provider; the rest of the
application is unaware of the difference.

---

## Email abstraction

`server/src/services/email.service.js`:

- **Azure configured** → `@azure/communication-email` sends the OTP.
- **Not configured** → the OTP is logged to the console and appended to
  `server/tmp/dev-emails.log`.

The API never claims a mail was sent when the provider did not accept it: the
response reports `emailDelivery.provider` and `emailDelivery.delivered`.

---

## Analytics flow

`VideoPlayer` posts events to `POST /api/analytics/events`
(`playback_start`, `buffer_start`, `quality_change`, …). The service stores
them in `QoeEvent` and the dashboard aggregates them into:

- plays (starts / completes / failures / buffer starts),
- completion and failure rates,
- buffering per play and average stall duration,
- daily play counts,
- quality distribution,
- most-watched titles,
- recent playback errors,
- watch-history completion statistics.

---

## Frontend structure

```
client/src/
├── App.jsx                 route table (lazy-loaded routes)
├── layouts/                MainLayout (Navbar/Footer), AdminLayout
├── components/             Logo, VideoCard, VideoRow, Hero, Navbar, Footer,
│                           VideoPlayer, ThemeToggle, Loader/Error/Empty states,
│                           Icons
├── context/                AuthContext, ToastContext, ThemeContext
├── hooks/                  useApi, useGenreRows, useWatchlistToggle
├── lib/                    api (axios), format, media
├── pages/                  one folder per route group
├── styles/                 tokens.css + 17 ordered stylesheet modules
└── test/                   Vitest specs
```

State handling is deliberately light: server state is fetched per page with
`useApi`, session state lives in `AuthContext`, transient feedback in
`ToastContext`, and the colour theme in `ThemeContext`. There is no global
store — the data set is small and the routes are independent.

### Styling and theming

`styles/tokens.css` defines every colour, type, radius and motion value. Two
theme blocks (`[data-theme="night"]`, `[data-theme="day"]`) resolve the same
token names, so components never branch on the theme themselves. `ThemeContext`
writes `data-theme` on `<html>`, and an inline script in `index.html` applies
the stored preference before first paint to avoid a flash.

The hero, details band, auth art panel, experience banner, footer and player are
deliberately dark in both themes. They re-declare the text and surface primitives
(scoped in `tokens.css`) so their descendants keep readable on-media contrast.

`index.css` is only an import list; **do not reorder it** — the modules are the
v1 rulesheet split at section boundaries and the cascade depends on that order.

---

## Scaling notes

| Concern | Current implementation | Production recommendation |
| --- | --- | --- |
| Transcoding | in-process queue, one job at a time | BullMQ + Redis worker, or containerised FFmpeg workers |
| Rate limiting | in-memory store | Redis-backed `express-rate-limit` store |
| Media | local disk | Azure Blob Storage + CDN (already supported) |
| Sessions | hashed refresh tokens in MongoDB | unchanged |
| Analytics | MongoDB aggregations | keep for v1; move to a time-series store at scale |
