# Environment variables

Copy `server/.env.example` to `server/.env` and fill in the values. The real
`.env` file is git-ignored — never commit it.

The client only needs `client/.env` (optional) — see the end of this document.

---

## Core server configuration

| Variable | Default | Required | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | `development` | yes | `development` enables the OTP console fallback; `production` enforces strict validation. |
| `PORT` | `5000` | no | API port. |
| `CLIENT_URL` | `http://localhost:5173` | yes | Comma-separated list of allowed browser origins (CORS + cookie behaviour). |
| `MONGO_URI` / `MONGODB_URI` | — | yes | MongoDB connection string. `MONGODB_URI` is accepted as an alias. |
| `COOKIE_DOMAIN` | *(unset)* | no | `Domain` attribute for the refresh cookie (needed when the API and client are on different subdomains). |

### JWT

| Variable | Default | Required | Description |
| --- | --- | --- | --- |
| `JWT_ACCESS_SECRET` | insecure dev fallback | production | Signing secret for short-lived access tokens. |
| `JWT_REFRESH_SECRET` | insecure dev fallback | production | Signing secret for refresh tokens. Must differ from the access secret. |
| `ACCESS_TOKEN_TTL` | `15m` | no | Access token lifetime (any `jsonwebtoken` duration string). |
| `REFRESH_TOKEN_TTL_DAYS` | `7` | no | Refresh token / cookie lifetime in days. |
| `BCRYPT_ROUNDS` | `10` | no | Password hashing cost. |

> In development, missing secrets fall back to clearly-labelled development
> values and a warning is logged. In production `validateEnv()` aborts the boot.

### Media processing

| Variable | Default | Required | Description |
| --- | --- | --- | --- |
| `FFMPEG_PATH` | `ffmpeg` | no | Path or command name of the FFmpeg binary. |
| `FFPROBE_PATH` | `ffprobe` | no | Path or command name of the FFprobe binary. |
| `MEDIA_STORAGE_PROVIDER` | `local` | no | `local` or `azure`. |
| `MEDIA_LOCAL_PATH` | `./uploads` | no | Storage root, resolved relative to `server/`. |
| `UPLOAD_MAX_BYTES` | `2147483648` (2 GiB) | no | Maximum accepted upload size. |
| `HLS_SEGMENT_TIME` | `6` | no | Segment duration in seconds. |

The resolver also checks `tools/ffmpeg/bin/ffmpeg.exe` and
`tools/ffmpeg/bin/ffprobe.exe` relative to the repository root, so the bundled
build works with no configuration.

### Azure Blob Storage

| Variable | Default | Required | Description |
| --- | --- | --- | --- |
| `AZURE_STORAGE_CONNECTION_STRING` | — | azure only | Connection string of the storage account. |
| `AZURE_STORAGE_CONTAINER` | `streamx-media` | azure only | Container that receives the HLS tree. Created on demand. |

### Azure Communication Services (email)

| Variable | Default | Required | Description |
| --- | --- | --- | --- |
| `AZURE_EMAIL_CONNECTION_STRING` | — | optional | ACS connection string used to send OTP mail. |
| `AZURE_EMAIL_SENDER` | — | optional | Verified sender address, e.g. `DoNotReply@your-domain.com`. |

If either value is missing the API falls back to the development console
provider, and `GET /api/health` reports
`services.email.provider = "development-console"`.

### Development helpers

| Variable | Default | Required | Description |
| --- | --- | --- | --- |
| `LOG_OTP_TO_CONSOLE` | `true` (dev) | no | Writes generated OTPs to the console and `server/tmp/dev-emails.log`. Forced off in production. |
| `EXPOSE_DEV_OTP` | `false` | no | Returns the OTP inside the API response. **Never enable in production** — `env.js` ignores it when `NODE_ENV=production`. |

### Seed script

| Variable | Default | Required | Description |
| --- | --- | --- | --- |
| `ADMIN_EMAIL` | `admin@streamx.dev` | no | Admin account created by `npm run seed`. |
| `ADMIN_PASSWORD` | `StreamX@2026` | no | Password for the seeded admin. |
| `ADMIN_RESET_PASSWORD` | `false` | no | Set to `true` to reset the admin password on every seed run. |
| `SEED_SKIP_MEDIA` | `false` | no | Equivalent to `npm run seed -- --skip-media`. |

---

## Client variables (`client/.env`)

| Variable | Default | Required | Description |
| --- | --- | --- | --- |
| `VITE_API_URL` | *(empty)* | no | Absolute API origin for separately hosted deployments, e.g. `https://api.streamx.example`. Leave empty to use the Vite dev proxy. |

> Only variables prefixed with `VITE_` are exposed to the browser bundle, and
> they are public. Never put a secret in a `VITE_` variable.

---

## How configuration is loaded

`server/src/config/env.js` loads `server/.env` with `dotenv` regardless of the
current working directory, then exports a frozen-by-convention `env` object.
`validateEnv()` is called once during boot:

- missing `MONGO_URI` → fatal
- missing JWT secrets in `production` → fatal
- `MEDIA_STORAGE_PROVIDER=azure` without credentials → fatal
- missing JWT secrets in development → warning + insecure development defaults
