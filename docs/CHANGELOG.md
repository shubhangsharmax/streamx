# Changelog

All notable changes to StreamX are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

---

## [2.0.0] — 2026-11-27

Complete v2.0 release combining Part 1 (identity & interface) and Part 2
(profiles, parental controls, player, admin, PWA, security).

### Added

#### Viewer Profiles & Parental Controls
- **Viewer profiles** (`pages/Profiles.jsx`, `components/ProfileSwitcher.jsx`):
  up to five named profiles per account, each with its own avatar colour, kids
  flag, maturity limit (G → TV-MA / All), optional 4–12 digit PIN, preferred
  quality (Auto / 360p / 480p / 720p) and autoplay preference. The active
  profile is stored in `localStorage` and sent with every API request via
  `x-streamx-profile`.
- **Parental controls** (server `utils/maturity.js`):
  catalogue and playback are filtered by the active profile's `maturityLimit`.
  A kids profile defaults to PG; unrestricted profiles see everything. The limit
  is enforced on every catalogue query, detail lookup and stream request so a
  protected profile can never discover or play a title above its ceiling.
- **Profile PIN protection**: 4–12 digit PIN required to switch to a protected
  profile or relax its maturity limit.
- **Default profile migration**: existing v1.0 accounts receive an unrestricted
  "Primary" profile on first sign-in (`ensureDefaultProfile`), preserving their
  catalogue visibility.

#### Personalised Recommendations
- **`GET /api/videos/recommended`**: ranks the published catalogue by the
  account's own watch history (weighted by recency), My List, shared genres and
  tags, with a popular fallback when there is no signal. The response includes
  the basis (`activity` or `popular`) and the top contributing genres.

#### Advanced Player (`components/VideoPlayer.jsx`)
- Picture-in-picture (`P`)
- Keyboard shortcut sheet (`?`) with J/L for ±10 s, arrow keys for ±5 s/volume
- Profile `preferredQuality` applied on manifest load (Auto / 360p / 480p / 720p)
- Hard 720p ceiling enforced client-side (manifest filter + `autoLevelCapping`)
  and server-side (stream controller quality filter)

#### Admin Accounts Console (`pages/admin/AdminUsers.jsx`)
- Paginated, searchable list of accounts with role toggle, verification state
- Inline preview of each account's viewer profiles (names, kids flag, maturity limit)
- Administrator cannot demote their own role

#### Session Management
- `GET /api/auth/sessions`: lists every active refresh session (device, user-agent, creation time)
- `POST /api/auth/sessions/revoke-others`: signs out all other devices with one click, keeping the current session

#### Password Strength Meter
- Real-time scoring (length, upper/lower case, digits, symbols) with coloured progress bar and descriptive label on registration

#### Progressive Web App
- `public/manifest.webmanifest`: installable app with shortcuts for Movies, Series, Search
- `public/sw.js`: offline-capable shell with hashed build assets, update-available toast, maskable icons (192 / 512)
- `components/PwaTools.jsx`: install prompt and update-available toast
- Service worker never caches API responses or media streams

#### Security Hardening
- Helmet HSTS and Referrer-Policy in production
- `Permissions-Policy` header removing camera/microphone/geolocation/interest-cohort
- `x-streamx-profile` added to the CORS allow-list
- Profile create/update schemas with maturity limit enum, PIN requirements and kids-profile coherence checks

#### Integration Test Suite
- `server/tests/profiles.integration.test.js`: 12 new specs covering profile CRUD, PIN protection, parental controls on catalogue and playback, 720p rendition cap, recommendations and session revocation

### Changed

- **Navbar**: account menu gains "Switch profile" (opens the sheet), "Manage profiles" and "Viewer profiles" links. Mobile drawer includes the same entries.
- **Footer**: adds "Viewer profiles" under Account.
- **Admin videos table**: shows the maturity rating badge coloured by severity (G/PG = muted, PG-13/TV-14 = warning, R/TV-MA = danger).
- **Stream controller**: returns `maxQuality: "720p"` and the title's `maturityRating` in the playback manifest.
- **Auth service**: `publicUser` now includes the account's viewer profiles so the client can render the switcher immediately.
- **Theme tokens**: new `--info` / `--info-text` / `--info-rgb` for informational badges (kids profiles, PIN-protected profiles).
- **Service worker scope**: only the app shell and hashed `/assets/` files are cached; `/api/*` and `/media/*` are always network-first.
- **Identity & Interface (Part 1)**:
  - Original StreamX logo mark (gradient aperture with play core), matching wordmark and favicon
  - Design token layer (`client/src/styles/tokens.css`): single source of truth for colour, typography, spacing, radius, motion
  - Two complete themes ("Day" and "Night") plus "System" preference following OS setting
  - Theme engine with instant switching, `localStorage` persistence, anti-flash bootstrap, `theme-color` meta update
  - Appearance panel on profile page with live theme description
  - Genres index built from live catalogue aggregate
  - Search upgrades: type-ahead suggestions, server-side type/genre/year filters, sorting
  - One-tap My List on every card and hero
  - Route-level code splitting with `React.lazy` (player bundle loads on demand)
  - Mobile navigation drawer with scroll locking, Escape-to-close
  - Stylesheet split into 17 ordered CSS modules with preserved cascade
  - All hard-coded colours replaced with semantic tokens
  - Cinematic dark surfaces preserved in Day Mode via scope blocks in `tokens.css`
  - Typography: Space Grotesk (display), Inter (body), JetBrains Mono (labels/metadata)

### Fixed

- Profile PIN now required when loosening a maturity limit or removing the PIN itself
- 720p hard cap enforced on both client and server — a mis-stored 1080p rendition can never be exposed
- `ProtectedRoute` and `AdminRoute` work with the new `ProfileProvider` wrapper
- Player's quality list explains why manual selection is unavailable when `hls.js` levels are empty
- Mobile navigation drawer stacking context issue resolved
- Tertiary text (`--muted-2`) now meets WCAG AA in both themes

### Notes

- No database migration required: existing accounts receive an unrestricted "Primary" profile on first sign-in
- Streaming ladder remains strictly 360p / 480p / 720p — no higher rendition generated, stored, or served
- Verified with `npm run lint`, `npm run test` (63/63 server, 19/19 client), `npm run build`, both contrast suites (WCAG AA), manual Day/Night review of every screen

---

## [1.0.0] — 2026-11-24

First complete release. The repository previously contained a small scaffold
(two in-memory catalogue endpoints and a single-page React demo); v1.0 turns it
into a working adaptive streaming platform. See [`docs/AUDIT.md`](AUDIT.md) for
the full before/after report.

### Added

#### Backend
- **Configuration layer** (`src/config/`): validated environment loading with
  production checks, `MONGO_URI`/`MONGODB_URI` support, IPv4-first DNS,
  Atlas URI normalisation for unescaped `@` in passwords, sanitised connection
  errors and background reconnection.
- **Data models**: `User` (roles, watchlist, hashed refresh tokens),
  `Video` (catalogue, media metadata, processing state, quality ladder),
  `Otp` (hashed, single-use, TTL), `WatchHistory` (resume positions),
  `QoeEvent` (playback telemetry).
- **Authentication**: registration with email OTP, login, refresh-token
  rotation with reuse detection, logout, password reset, profile update,
  in-memory access tokens, `httpOnly` refresh cookie scoped to `/api/auth`.
- **Email service**: Azure Communication Services provider with a development
  console/`dev-emails.log` fallback; the API never claims a mail was sent when
  the provider failed.
- **Catalogue API**: pagination, search, genre/type/year filters, six sort
  modes, featured/trending/recent collections, genre index, related titles,
  detail endpoint with resume position and view counting.
- **Streaming API**: playback manifest, master playlist, rendition playlists and
  segments, WebVTT subtitles, authorised downloads, `409 VIDEO_NOT_READY`
  gating, traversal protection and cache headers.
- **Transcoding pipeline**: FFprobe inspection, adaptive 360p/480p/720p HLS
  ladder filtered by source height, master playlist generation, poster and
  thumbnail extraction, single-concurrency queue with progress and error
  reporting.
- **Storage abstraction**: local filesystem and Azure Blob Storage providers
  behind one interface, including public artwork publishing and cleanup.
- **Admin API**: dashboard statistics, video list, multipart upload,
  metadata-only creation, update, delete, publish/unpublish, re-transcode,
  upload diagnostics.
- **Analytics**: QoE event ingestion and aggregation (plays, completion,
  buffering, quality distribution, most watched, errors).
- **User area API**: watchlist add/remove/list, watch history upsert/list/delete.
- **Platform middleware**: Helmet, CORS allow-list, compression, rate limits
  (global/auth/login/OTP/analytics), Zod validation, NoSQL sanitiser, upload
  extension + MIME filtering, centralised error envelope.
- **Tooling**: database seed with real FFmpeg-generated demo media, syntax
  checker, FFmpeg pipeline verification script, 51 automated tests.

#### Frontend
- Complete React Router v7 application with public, protected and admin-only
  routes plus 403/404 pages.
- Design system (`index.css`): dark theme, responsive grids, rows, cards,
  buttons, modals, toasts, skeletons, focus states.
- **Home**: hero, featured row, trending row, top-10 ranking, continue
  watching, genre rows.
- **Browse**: live search, genre/type/year filters, sorting, pagination.
- **Search page**, **details page** (synopsis, cast, related, resume, watchlist
  toggle) and **watch page**.
- **Custom HLS player**: adaptive bitrate, manual 360p/480p/720p switch,
  subtitle tracks, resume, fullscreen, keyboard shortcuts, buffering and error
  states, QoE telemetry.
- **Auth pages**: login, register, OTP verification, forgot/reset password,
  with inline field validation and resend cooldown.
- **Profile, My List and History** pages.
- **Admin area**: dashboard, video manager, upload form with progress, QoE
  analytics dashboard.
- Axios client with in-memory access token, single-flight silent refresh on
  `401`, typed error helpers.
- `AuthContext`, `ToastContext`, reusable loader/error/empty states, icon set.
- 19 automated tests (Vitest + Testing Library), oxlint clean, verified
  production build.

#### Documentation
- `README.md` plus `docs/`: audit report, installation, environment reference,
  MongoDB/Atlas guide, Azure guide, FFmpeg guide, API reference, database
  schema, architecture, testing, troubleshooting, deployment and changelog.

### Changed
- `server/src/index.js` now boots through a validated configuration, connects
  with retry, and shuts down gracefully on `SIGINT`/`SIGTERM`.
- `server/src/app.js` assembles the middleware chain and route modules.
- `client/vite.config.js` proxies `/api` and `/media` to the API and uses the
  function form of `manualChunks` required by Vite 8 / Rolldown.
- `client/package.json` and `server/package.json` expose `dev`, `start`,
  `seed`, `test`, `test:watch`, `check`, `lint`, `build` and `preview` scripts.

### Fixed
- Atlas connection strings containing an unescaped `@` in the password are
  repaired automatically instead of failing with "Invalid connection string".
- FFmpeg/FFprobe binaries are resolved against `PATH` (including `PATHEXT` on
  Windows), so a missing binary is reported before a job is queued rather than
  failing mid-encode.
- `findOneAndUpdate` calls use `returnDocument: "after"` instead of the
  deprecated `new` option (removes the Mongoose 9 warning).
- The stale `npm run check` path (`scripts/syntax-check.js`) now points at
  `src/scripts/syntax-check.js`.
- `GET /api/videos?sort=views` no longer answers `422` — `views` was missing
  from the query schema even though the controller supported it.
- The transcode queue re-reads the video with `+originalFilePath`, so uploads
  finished by the admin dashboard are encoded instead of failing with
  "Source video path is missing".
- The seed restores duration, renditions and publication state from a sidecar
  `manifest.json` (or by parsing the master playlist), so restarting the
  in-memory development server no longer leaves an empty catalogue.
- `VideoCard` no longer nests a `<Link>` inside a `<Link>` (invalid HTML that
  React reported as a hydration error).
- The player prefers `hls.js` whenever MediaSource is available, so the manual
  quality menu lists the real 360p/480p/720p renditions instead of falling back
  to native playback with a single "Auto" entry.
- Genre chip counts are scoped to the browsed content type (movies vs. series).
- Images never render an empty `src` attribute, and failed retries no longer
  surface as unhandled promise rejections.
- Related titles fall back to shared tags and the same content type, so the
  "More like this" rail stays populated on every title.

### Removed
- Legacy in-memory video controller and route (`videoController.js`,
  `videoRoutes.js`).
- Unused Vite boilerplate (`client/src/App.css`, `client/src/assets/*`).

### Security
- Refresh tokens are stored hashed and rotated on every use; replay revokes all
  sessions.
- OTPs are hashed, single-use, attempt-limited (5) and expire after 10 minutes.
- Passwords use bcrypt; the access token never touches persistent storage.
- Uploads are validated by extension **and** MIME type and size-capped.
- Request payloads are validated with Zod and sanitised against NoSQL
  operator injection.
- `server/.env` is git-ignored; only `.env.example` files are committed.

---

## [0.1.0] — pre-v1.0 scaffold

- React 19 + Vite 8 single page rendering a hard-coded list of four titles.
- Express server exposing `/api/health` and an in-memory `/api/videos`.
- MongoDB connection helper without error handling or timeouts.