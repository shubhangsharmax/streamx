# Testing

StreamX has two automated suites plus a manual pipeline check.

| Suite | Tooling | Command | Coverage |
| --- | --- | --- | --- |
| Backend unit | Vitest | `cd server && npm test` | URI normalisation, slugs, durations, pagination, regex escaping, OTP/token hashing |
| Backend API integration | Vitest + Supertest + `mongodb-memory-server` | `cd server && npm test` | Every HTTP endpoint, auth flows, validation, permissions, streaming, admin, analytics |
| Backend transcode integration | Vitest + real FFmpeg | `cd server && npm test` | Uploaded source → queued job → HLS ladder on disk (skipped automatically when FFmpeg is missing) |
| Frontend | Vitest + Testing Library | `cd client && npm test` | Formatting helpers, `VideoCard`, route guards (`ProtectedRoute`, `AdminRoute`) |
| Pipeline check | Node script + FFmpeg | `cd server && node src/scripts/verify-pipeline.js` | Real 720p source → 360/480/720p HLS ladder, master playlist, artwork |
| Syntax check | Node `--check` | `cd server && npm run check` | Every server module parses |

Current status: **51 backend tests** and **19 frontend tests** pass.

---

## Backend

```powershell
cd server
npm test                 # everything
npx vitest run tests/unit.test.js            # unit only
npx vitest run tests/api.integration.test.js  # API only
npx vitest watch                            # watch mode
```

### How the integration suite works

`server/tests/setup.js` runs before every test file and sets:

```dotenv
NODE_ENV=test
JWT_ACCESS_SECRET=…
JWT_REFRESH_SECRET=…
EXPOSE_DEV_OTP=true     # so the OTP flow is testable without an inbox
LOG_OTP_TO_CONSOLE=false
MEDIA_LOCAL_PATH=./tmp/test-media   # generated media never touches server/uploads
```

`dotenv` never overrides existing environment variables, so the real
`server/.env` cannot leak into a test run.

`tests/api.integration.test.js`:

1. starts an **in-memory MongoDB** (`mongodb-memory-server`) — no Atlas, no
   local `mongod`, no network dependency,
2. connects Mongoose to it and creates the Express app,
3. seeds fixtures: a viewer, an admin, an unverified account, and videos
   (published, draft, processing),
4. exercises the API with Supertest,
5. tears the database down in `afterAll`.

Because the same MongoDB instance is shared by the file, `fileParallelism` is
disabled in `server/vitest.config.js`.

`tests/transcode.integration.test.js`:

1. locates FFmpeg (`FFMPEG_PATH`, then `tools/ffmpeg/bin/ffmpeg.exe`, then
   `ffmpeg` on `PATH`) — the test is **skipped automatically** when none is
   available, so the suite still passes on a machine without FFmpeg,
2. generates a 6-second 640×360 source with FFmpeg's `lavfi` filters,
3. stores it exactly like an admin upload would (`originalFilePath` is a
   `select: false` field, so it has to be read back explicitly),
4. pushes the id onto the real transcode queue and polls until the job
   finishes,
5. asserts the document reaches `ready`, that the renditions and master
   playlist exist on disk and that the queue drains.

This test is the regression net for the queue losing the hidden source path
(`Source video path is missing`).

### What the integration suite covers

| Area | Examples |
| --- | --- |
| Service metadata | root banner, health status, 404 envelope |
| Catalogue | publication filtering, genre/type/year filters, search, sorting (every supported `sort` value), pagination, validation errors, featured/trending/recent/genres (including per-type counts), detail by slug and id, related videos, draft visibility |
| Authentication | register → wrong OTP → correct OTP → session → refresh rotation → logout → revoked refresh, unverified login, wrong password, duplicate registration, full password-reset flow, profile update, protected-route guard |
| Watchlist | auth required, add/list/remove, idempotency, unknown video |
| History | upsert, resume lookup, completion threshold, list, delete, clear, validation |
| Streaming | manifest, absolute URLs, `409 VIDEO_NOT_READY`, unknown video, protected download |
| Administration | role gate, dashboard, draft listing, metadata-only creation, publish guard, metadata validation, update + publish, delete, QoE ingestion and analytics |

### Adding a test

```js
import { describe, expect, it } from "vitest";
import request from "supertest";

describe("my feature", () => {
  it("does the thing", async () => {
    const response = await request(app).get("/api/thing");
    expect(response.status).toBe(200);
  });
});
```

`app` is created in the shared `beforeAll` of the integration file; add new
files to `server/tests/` and they are picked up automatically.

---

## Frontend

```powershell
cd client
npm test
npx vitest watch
```

`client/src/test/setup.js` imports `@testing-library/jest-dom/vitest` and
performs automatic cleanup between tests. `vite.config.js` already contains the
Vitest configuration (jsdom environment, `include: ['src/**/*.test.{js,jsx}']`).

Current specs:

| File | Assertions |
| --- | --- |
| `src/test/format.test.js` | duration/clock formatting, progress clamping, truncation, title case, invalid input |
| `src/test/VideoCard.test.jsx` | detail and play links, metadata, featured badge, progress bar, artwork fallback, empty video |
| `src/test/ProtectedRoute.test.jsx` | loading state, redirect for anonymous users, render for signed-in users, admin-only routing |

### Testing a component that talks to the API

```js
import { vi } from "vitest";
import api from "../lib/api";

vi.mock("../lib/api", () => ({
  default: { get: vi.fn() },
  getErrorMessage: (e) => e?.message ?? "error",
  setAccessToken: vi.fn(),
  setAuthLostHandler: vi.fn(),
  refreshSession: vi.fn(),
}));
```

---

## Manual verification checklist

1. `GET /api/health` → `"status":"ok"`.
2. `npm run seed` → eight titles with HLS media.
3. Open a title → the details page loads, "Play" starts the player.
4. Switch quality between 360p/480p/720p → the player changes level and a
   `quality_change` event is recorded.
5. Close the tab halfway through, reopen the title → the resume prompt appears.
6. Add a title to My List → it appears under *My List* after a reload.
7. Sign in as the admin → the dashboard shows users, videos, engagement and the
   transcode queue.
8. Upload an MP4 → the status moves `pending → processing → ready` and the
   title becomes playable.
9. Publish it → it appears on the homepage.

### Admin upload smoke test (real FFmpeg)

```powershell
# 1. Create a short source file
& .\tools\ffmpeg\bin\ffmpeg.exe -y -f lavfi -i "testsrc2=size=1280x720:rate=25:duration=8" `
  -f lavfi -i "sine=frequency=440:duration=8" -c:v libx264 -preset veryfast `
  -pix_fmt yuv420p -c:a aac -shortest .\server\tmp\upload-test.mp4

# 2. Sign in as admin@streamx.dev / StreamX@2026 and open
#    http://localhost:5173/admin/upload
# 3. Pick the file, fill in a title/description/genre, press
#    "Upload and transcode"
```

Expected result: the panel shows `PENDING → READY`, `100%`, and the three
renditions `360p · 480p · 720p`. Open the title page to confirm it plays.

---

## CI suggestions

```yaml
# .github/workflows/ci.yml
jobs:
  test:
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npm ci --prefix server
      - run: npm ci --prefix client
      - run: npm run check --prefix server
      - run: npm test --prefix server
      - run: npm test --prefix client
      - run: npm run lint --prefix client
      - run: npm run build --prefix client
```
