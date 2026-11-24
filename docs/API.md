# REST API reference

Base URL: `http://localhost:5000` (development) · All responses are JSON.

---

## Conventions

### Success envelope

```json
{
  "success": true,
  "message": "Videos fetched successfully",
  "data": [ ... ],
  "count": 12,
  "pagination": { "page": 1, "limit": 12, "total": 48, "pages": 4, "hasNext": true, "hasPrev": false }
}
```

### Error envelope

```json
{
  "success": false,
  "message": "Validation failed",
  "code": "VALIDATION_ERROR",
  "errors": [{ "field": "email", "message": "Please provide a valid email address" }]
}
```

`debug` is included only outside production.

### Authentication

| Scheme | Usage |
| --- | --- |
| `Authorization: Bearer <accessToken>` | Access token, returned by register/verify/login/refresh. |
| `streamx_refresh` cookie | Refresh token, `httpOnly`, `SameSite=Lax`, path `/api/auth`. Sent automatically by the browser. |

Access tokens expire after `ACCESS_TOKEN_TTL` (default 15 minutes). The client
refreshes them transparently on a `401` and retries the original request once.

### Common status codes

| Code | Meaning |
| --- | --- |
| `400` | Invalid input (bad identifier, wrong state). |
| `401` | Missing, expired or invalid token. |
| `403` | Authenticated but not allowed (admin-only route, download disabled). |
| `404` | Resource not found (also used for unpublished videos seen by anonymous users). |
| `409` | State conflict (`VIDEO_NOT_READY`). |
| `413` | Upload larger than `UPLOAD_MAX_BYTES`. |
| `422` | Zod validation failure. |
| `429` | Rate limit exceeded. |
| `502` | External provider (email/storage) failed. |
| `503` | Database unavailable (`/api/health`). |

---

## Service endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/` | — | API banner and endpoint index. |
| `GET` | `/api` | — | Route listing. |
| `GET` | `/api/health` | — | Liveness/readiness: database, email, storage, transcode queue. `200` when healthy, `503` when the DB is down. |

---

## Authentication — `/api/auth`

| Method | Path | Body / query | Description |
| --- | --- | --- | --- |
| `POST` | `/register` | `{ name, email, password }` | Creates an account and sends a verification OTP. `201`. |
| `POST` | `/login` | `{ email, password }` | Verifies credentials, returns an access token + sets the refresh cookie. `403` if the email is not verified. |
| `POST` | `/send-otp` | `{ email, purpose }` | Re-sends a code. `purpose` is `verify_email` (default) or `password_reset`. |
| `POST` | `/verify-otp` | `{ email, otp, purpose? }` | Verifies the code. For `verify_email` it returns a session; for `password_reset` it returns a `resetToken`. |
| `POST` | `/refresh` | cookie | Rotates the refresh token and returns a new access token. |
| `POST` | `/logout` | cookie | Revokes the refresh token and clears the cookie. |
| `POST` | `/forgot-password` | `{ email }` | Always returns the same response (no account enumeration). |
| `POST` | `/reset-password` | `{ resetToken }` or `{ email, otp }` plus `{ password }` | Sets a new password and revokes all sessions. |
| `GET` | `/me` | access token | Current profile + watchlist. |
| `PATCH` | `/me` | access token | Updates `name` and/or `profileImage`. |

### Registration example

```powershell
$body = @{ name = "Ada"; email = "ada@example.com"; password = "Sup3rSecret" } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/auth/register `
  -ContentType "application/json" -Body $body
```

```json
{
  "success": true,
  "message": "Account created. Email delivery is not configured; the code was logged on the server.",
  "data": {
    "email": "ada@example.com",
    "otpRequired": true,
    "emailDelivery": {
      "provider": "console",
      "delivered": false,
      "expiresInSeconds": 600,
      "cooldownSeconds": 60
    }
  }
}
```

With `EXPOSE_DEV_OTP=true` (development only) the response also contains
`emailDelivery.devOtp`.

### Password rules

Minimum 8 characters, must contain a letter and a digit, maximum 72 characters
(bcrypt limit).

---

## Catalogue — `/api/videos`

| Method | Path | Query | Description |
| --- | --- | --- | --- |
| `GET` | `/` | `page`, `limit`, `search`/`q`, `genre`, `type`, `year`, `sort`, `featured`, `includeUnpublished` | Paginated catalogue. |
| `GET` | `/genres` | — | Distinct genres with counts. |
| `GET` | `/featured` | — | Up to 6 featured titles. |
| `GET` | `/trending` | `limit` | Sorted by trending score then views. |
| `GET` | `/recent` | `limit` | Newest first. |
| `GET` | `/search` | `q`, `page`, `limit` | Search across title, description, genre and tags. |
| `GET` | `/genre/:genre` | `page`, `limit` | Titles in one genre (case-insensitive exact match). |
| `GET` | `/:id/related` | — | Up to 8 titles from the same genre. |
| `GET` | `/:id` | — | Detail page: video, related titles and resume position. Accepts an ObjectId **or** a slug. |

`sort` accepts `newest` (default), `oldest`, `title`, `rating`, `year`,
`views`, `trending`.

Unpublished titles are only visible to administrators (`includeUnpublished=true`
or an admin bearer token).

Example response item:

```json
{
  "_id": "66a1…",
  "title": "The Dark Horizon",
  "slug": "the-dark-horizon",
  "description": "…",
  "genre": "Action",
  "contentType": "movie",
  "releaseYear": 2026,
  "duration": 5400,
  "rating": 8.6,
  "maturityRating": "PG-13",
  "cast": ["Mara Voss"],
  "tags": ["thriller"],
  "posterUrl": "/media/public/<id>/poster.jpg",
  "backdropUrl": "/media/public/<id>/backdrop.jpg",
  "availableQualities": [
    { "label": "720p", "height": 720, "bandwidth": 3200000, "playlist": "/api/stream/<id>/720p/index.m3u8" }
  ],
  "published": true,
  "views": 1234,
  "featured": true,
  "processingStatus": "ready"
}
```

---

## Streaming — `/api/stream`

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/:videoId` | optional | Playback manifest: master playlist URL, qualities, subtitles, poster, resume position. |
| `GET` | `/:videoId/master.m3u8` | optional | Master playlist (`application/vnd.apple.mpegurl`). Redirects to the blob URL in Azure mode. |
| `GET` | `/:videoId/:quality/:file` | optional | Rendition playlist or media segment. |
| `GET` | `/:videoId/subtitles/:file` | optional | WebVTT subtitle track. |
| `GET` | `/:videoId/download` | required | Downloads the original file when `downloadable` is true. |

`409 VIDEO_NOT_READY` is returned while `processingStatus !== "ready"`.

Manifest example:

```json
{
  "success": true,
  "data": {
    "videoId": "66a1…",
    "title": "The Dark Horizon",
    "duration": 5400,
    "masterPlaylist": "http://localhost:5000/api/stream/66a1…/master.m3u8",
    "qualities": [
      { "label": "720p", "height": 720, "bandwidth": 3200000, "playlist": "http://localhost:5000/api/stream/66a1…/720p/index.m3u8" }
    ],
    "subtitles": [],
    "poster": "http://localhost:5000/media/public/66a1…/poster.jpg",
    "storageProvider": "local",
    "downloadable": false,
    "resume": { "position": 412, "duration": 5400, "percentage": 8 }
  }
}
```

Static artwork is served from `/media/public/...` (long cache, immutable).

---

## Watchlist — `/api/watchlist` (access token required)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/` | Paginated list of saved titles. |
| `POST` | `/:videoId` | Adds a title (idempotent). |
| `DELETE` | `/:videoId` | Removes a title. |

---

## History — `/api/history` (access token required)

| Method | Path | Body | Description |
| --- | --- | --- | --- |
| `GET` | `/` | — | Paginated watch history, newest first. |
| `POST` | `/` | `{ videoId, progress, duration?, completed? }` | Upserts the resume position. `completed` is derived automatically at ≥ 95 %. |
| `GET` | `/:videoId` | — | Resume position for one title. |
| `DELETE` | `/:videoId` | — | Removes one entry. |
| `DELETE` | `/` | — | Clears the whole history. |

---

## Analytics — `/api/analytics`

| Method | Path | Body | Description |
| --- | --- | --- | --- |
| `POST` | `/events` | `{ videoId, sessionId, type, position?, duration?, quality?, bufferDuration?, message? }` | Records a QoE event. `202`. Works for anonymous and signed-in viewers. |

`type` is one of `playback_start`, `playback_pause`, `playback_complete`,
`buffer_start`, `buffer_end`, `playback_error`, `quality_change`, `progress`,
`seek`.

---

## Administration — `/api/admin` (admin token required)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/dashboard` | Users, videos, engagement, recent activity, queue + FFmpeg status. |
| `GET` | `/analytics?days=30` | QoE metrics for the last N days. |
| `GET` | `/diagnostics` | Upload limits, allowed formats, storage provider, FFmpeg status. |
| `GET` | `/videos` | All videos including drafts (`page`, `limit`, `search`, `status`). |
| `POST` | `/videos` | Creates a video. `multipart/form-data` with a `video` file, or JSON metadata only. |
| `GET` | `/videos/:id` | Full admin view of one video. |
| `PUT` | `/videos/:id` | Updates metadata. |
| `DELETE` | `/videos/:id` | Deletes the video, its media, watchlist references, history and QoE events. |
| `POST` | `/videos/:id/publish` | Publishes (`{"published": true}`) or unpublishes. `409` if not transcoded. |
| `POST` | `/videos/:id/retranscode` | Re-queues the FFmpeg job. `202`. |

### Upload

```powershell
curl.exe -X POST http://localhost:5000/api/admin/videos `
  -H "Authorization: Bearer $TOKEN" `
  -F "title=My Film" `
  -F "description=A description of at least ten characters." `
  -F "genre=Documentary" `
  -F "releaseYear=2026" `
  -F "video=@C:\videos\my-film.mp4"
```

Accepted extensions: `.mp4`, `.mkv`, `.mov`, `.webm`, `.avi`, `.m4v` (the MIME
type must match). The response is `201`; transcoding continues in the
background and the dashboard shows the progress.

---

## Rate limits

| Scope | Limit |
| --- | --- |
| Global (`/api`) | 600 requests / 15 min |
| Authentication routes | 30 requests / 15 min |
| Login | 15 requests / 15 min |
| OTP requests | 8 requests / 10 min |
| Analytics events | 120 requests / 1 min |

Rate limiting is disabled when `NODE_ENV=test`.

---

## cURL quick reference

```powershell
$TOKEN = (Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/auth/login `
  -ContentType "application/json" `
  -Body '{"email":"demo@streamx.dev","password":"Demo@2026"}').data.accessToken

Invoke-RestMethod -Uri "http://localhost:5000/api/videos?limit=3&sort=rating" `
  -Headers @{ Authorization = "Bearer $TOKEN" }

Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/history `
  -Headers @{ Authorization = "Bearer $TOKEN" } `
  -ContentType "application/json" `
  -Body '{"videoId":"<id>","progress":120,"duration":5400}'
```
