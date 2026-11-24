# Troubleshooting

Symptoms → cause → fix.

---

## The API will not start / database errors

### `MongoDB Atlas refused the connection. Add this machine's public IP…`

Atlas refuses the TLS handshake for addresses that are not in the **Network
Access** allow-list.

```powershell
curl.exe -s https://api.ipify.org
```

Add that address in Atlas → *Network Access* → *Add IP Address* (or
`0.0.0.0/0` for development) and wait for the entry to become **Active**.

### `ssl3_read_bytes:tlsv1 alert internal error`

Same root cause, surfaced during the TLS handshake.

### `Operation \`videos.find()\` buffering timed out after 10000ms`

The database is unreachable. The API keeps running (so `/api/health` can report
the degraded state) but every database query times out. Fix the connection,
then restart the API.

### `Authentication failed`

Wrong database user, or the user has no read/write privilege on the database.
The user must live in the **same Atlas project** as the cluster.

### `Invalid connection string`

The URI contains an unescaped `@` (or `: / ? # [ ] %`) in the password.
Percent-encode it, or rely on `normalizeMongoUri()` which repairs the common
cases automatically.

Full error decoder: [`docs/MONGODB.md`](MONGODB.md).

---

## FFmpeg problems

### `FFmpeg is not available…` (code `FFMPEG_NOT_FOUND`)

```powershell
cd server
node --input-type=module -e "import { ffmpegStatus } from './src/services/transcode.service.js'; console.log(ffmpegStatus())"
```

If `available` is `false`, install FFmpeg or set `FFMPEG_PATH` /
`FFPROBE_PATH`. The bundled `tools/ffmpeg/bin/ffmpeg.exe` is detected
automatically.

### `Unable to run ffprobe: spawn ffprobe ENOENT`

A stale binary path in `FFMPEG_PATH` / `FFPROBE_PATH`. Clear the variables to
use the bundled build, or point them at real files.

### `The uploaded file does not contain a video stream`

The file is audio-only, an image, or an unsupported container. Convert it to
H.264/AAC MP4 first.

### `ffmpeg exited with code 1`

Look at the tail of the error message — it contains the last FFmpeg lines.
Typical causes: unsupported codec, missing audio encoder, or a truncated file.

### `Source video path is missing`

The transcode job could not find the uploaded source file. The upload writes it
to `server/uploads/originals/<videoId>/source.<ext>` and stores the path in the
hidden `originalFilePath` field. If that field is empty, the source was moved
or deleted manually — re-upload the file, or use **Re-transcode** after
restoring it.

### Transcode is very slow

CPU-only encoding of a long file. The queue intentionally runs one job at a
time. For long-form content, pre-encode the ladder outside StreamX and upload
the finished HLS tree, or move the queue to a dedicated worker.

---

## Playback problems

### `VIDEO_NOT_READY` (409)

`processingStatus` is not `ready`. Open the admin dashboard to see the status
and the stored `processingError`, then use **Re-transcode**.

### The player shows "This video is still being prepared"

Same as above — the API refuses to serve a manifest for an unprocessed title.

### The player loads but stays buffering

- The master playlist was requested but the rendition files are missing →
  the storage was cleaned up; re-transcode.
- The browser cannot reach the API → check the Vite proxy and the
  `CLIENT_URL` value.
- Safari plays HLS natively, Chrome/Firefox use `hls.js` — make sure the
  `player` chunk was not blocked by a CSP policy.

### Quality switch does nothing

The title only has one rendition (the source was lower than 360p). The quality
menu lists the renditions that actually exist.

---

## Authentication problems

### I never received an OTP

Without Azure Email configured the code is only in the API console and in
`server/tmp/dev-emails.log`. Read it:

```powershell
Get-Content server\tmp\dev-emails.log -Tail 5
```

In development you can also set `EXPOSE_DEV_OTP=true` and read
`data.emailDelivery.devOtp` from the response.

### `Please wait 60s before requesting another code`

The resend cooldown (60 s) applies per email and purpose. Wait, or use a
different account.

### `Session expired. Please sign in again.`

The access token expired (15 min) *and* the refresh token was rejected —
usually because it was rotated in another tab, revoked by logout, or the
browser blocked the cookie. Sign in again.

### The refresh cookie is missing in the browser

- The cookie path is `/api/auth`; it is only sent to those endpoints — that is
  intentional.
- `SameSite=Lax` means cross-site requests do not carry it. If the client and
  API are on different sites, set `NODE_ENV=production` (the cookie becomes
  `Secure; SameSite=None`) and configure `COOKIE_DOMAIN`.
- Check `curl.exe -i http://localhost:5000/api/auth/login` for the
  `Set-Cookie` header.

### `429 Too many authentication attempts`

The rate limiter (30 auth requests / 15 min, 15 logins / 15 min) was hit.
Wait 15 minutes or restart the API (the in-memory store resets).

---

## Frontend problems

### The client shows "Cannot reach the API"

- Is the API running on port 5000? `curl.exe -s http://localhost:5000/api/health`
- Is the Vite proxy configured? It forwards `/api` and `/media` to
  `http://localhost:5000` (see `client/vite.config.js`).
- Is `CLIENT_URL` in `server/.env` set to the exact origin you open
  (`http://localhost:5173`)? A mismatch makes the browser block the
  credentialed request.

### `Failed to resolve import` after installing dependencies

Run `npm install` in the folder that owns the failing import (`server` or
`client`) and make sure you are not mixing CommonJS/ESM — both packages use
`"type": "module"`.

### The build fails on `manualChunks`

Vite 8 / Rolldown requires the function form of `manualChunks`, which the
project already uses.

### Port 5173 is already in use

```powershell
npx vite --port 5174
```

The API accepts any `http://localhost:<port>` origin in development, so no
server-side change is needed.

---

## Database / data problems

### The catalogue is empty

```powershell
cd server
npm run seed
```

Check the last line of the seed output — it reports
`Done. Videos: 8 (8 published).`. If it says `0 published`, the seed ran
against a database where the titles are still drafts; run `npm run seed`
again. With `npm run dev:local` the in-memory database starts empty on every
run, so the catalogue is only available while that process is running.

### Titles exist but the homepage is empty

Only **published** titles are public. Open *Admin → Videos* and publish them,
or re-run the seed (which publishes the demo catalogue).

### Duplicate key error on `email` / `slug`

The seed is idempotent for users but re-uses titles. Drop the collection or
use `npm run seed -- --force-media` after cleaning up:

```js
db.videos.deleteMany({});
```

### The OTP collection grows

`Otp` documents expire through a TTL index; MongoDB removes them within a
minute of `expiresAt`.

---

## Still stuck?

Collect these details before reporting an issue:

```powershell
node -v
npm -v
ffmpeg -version
curl.exe -s http://localhost:5000/api/health
cd server; node src/scripts/verify-pipeline.js
cd client; npm run build
```

Attach the API console output from the moment the problem occurs.
