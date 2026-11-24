# Deployment

StreamX runs as two processes: an Express API and a static SPA. The API needs
MongoDB and FFmpeg; the client is a static bundle.

---

## 1. Build the client

```powershell
cd client
npm ci
npm run lint
npm test
npm run build        # → client/dist
```

`client/dist` is a static bundle. Serve it with Vite preview, Nginx, IIS or
any static host.

---

## 2. Prepare the API

```powershell
cd server
npm ci --omit=dev
```

Install FFmpeg on the target machine (or copy `tools/ffmpeg/bin`) and point
`FFMPEG_PATH` / `FFPROBE_PATH` at it.

---

## 3. Production environment

```dotenv
NODE_ENV=production
PORT=5000
CLIENT_URL=https://streamx.example.com

MONGODB_URI=mongodb+srv://user:<encoded-password>@cluster0.example.mongodb.net/streamx?retryWrites=true&w=majority

JWT_ACCESS_SECRET=<64 hex characters>
JWT_REFRESH_SECRET=<a different 64 hex characters>
ACCESS_TOKEN_TTL=15m
REFRESH_TOKEN_TTL_DAYS=7

MEDIA_STORAGE_PROVIDER=azure
AZURE_STORAGE_CONNECTION_STRING=DefaultEndpointsProtocol=https;AccountName=...;AccountKey=...;EndpointSuffix=core.windows.net
AZURE_STORAGE_CONTAINER=streamx-media

AZURE_EMAIL_CONNECTION_STRING=endpoint=https://...;accesskey=...
AZURE_EMAIL_SENDER=DoNotReply@streamx.example.com
```

Production rules enforced by `validateEnv()`:

- JWT secrets are **mandatory** (the API refuses to boot without them).
- `MEDIA_STORAGE_PROVIDER=azure` requires the Blob connection string and
  container name.
- `EXPOSE_DEV_OTP` is ignored, `LOG_OTP_TO_CONSOLE` is forced off.
- The refresh cookie becomes `Secure; SameSite=None` — the API **must** be
  served over HTTPS.

---

## 4. Run the API as a service

### Windows — NSSM

```powershell
nssm install StreamX "C:\Program Files\nodejs\node.exe" "D:\streamx\StreamX\server\src\index.js"
nssm set StreamX AppDirectory D:\streamx\StreamX\server
nssm set StreamX AppEnvironmentExtra NODE_ENV=production
nssm start StreamX
```

### Linux — systemd

```ini
# /etc/systemd/system/streamx.service
[Unit]
Description=StreamX API
After=network.target

[Service]
Type=simple
User=streamx
WorkingDirectory=/srv/streamx/server
ExecStart=/usr/bin/node src/index.js
Restart=always
Environment=NODE_ENV=production
EnvironmentFile=/srv/streamx/server/.env

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now streamx
```

The API handles `SIGINT`/`SIGTERM`: it stops accepting connections, closes
MongoDB and exits (10-second hard timeout).

---

## 5. Reverse proxy (Nginx)

```nginx
server {
  listen 443 ssl http2;
  server_name streamx.example.com;

  ssl_certificate     /etc/letsencrypt/live/streamx.example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/streamx.example.com/privkey.pem;

  client_max_body_size 2G;      # match UPLOAD_MAX_BYTES

  location /api/ {
    proxy_pass http://127.0.0.1:5000;
    proxy_http_version 1.1;
    proxy_set_header Host              $host;
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 300s;           # long uploads / transcodes
    proxy_request_buffering off;
  }

  location /media/ {
    proxy_pass http://127.0.0.1:5000;
    proxy_set_header Host $host;
  }

  location / {
    root /srv/streamx/client/dist;
    try_files $uri $uri/ /index.html;  # SPA fallback
  }
}
```

The API sets `trust proxy` automatically when `NODE_ENV=production`, so the
rate limiter sees the real client IP.

---

## 6. Azure deployment (App Service)

1. **Build on the build machine** and publish `server` with
   `npm ci --omit=dev` (or `az webapp up` with the Node 20 stack).
2. Configure the app settings from section 3 in the portal
   (*Configuration → Environment variables*).
3. Mount a persistent share for local media, or switch to Azure Blob Storage
   (recommended — the container is created automatically).
4. Set `MEDIA_LOCAL_PATH` to the mounted path, e.g. `/home/data/uploads`.
5. FFmpeg: the Linux App Service image includes FFmpeg. On Windows use the
   bundled build or install the `ffmpeg` package.

```powershell
az webapp up --name streamx-api --runtime "node:20" --resource-group streamx
az webapp config set --name streamx-api --resource-group streamx `
  --env-vars NODE_ENV=production CLIENT_URL=https://streamx.example.com ...
```

---

## 7. Health checks and monitoring

| Signal | Where |
| --- | --- |
| Liveness | `GET /api/health` → `200` when the database is connected, `503` otherwise |
| Service status | `data.services.email`, `data.services.storage`, `data.services.transcoding` |
| Queue depth | `data.services.transcoding.waiting` |
| Errors | `data.debug` is only present outside production — use server logs |

Suggested checks:

- **Liveness**: `GET /api/health` every 30 s.
- **Readiness**: the same endpoint — it returns `503` while MongoDB is down,
  so a load balancer can drain the instance.

---

## 8. Pre-deployment checklist

- [ ] `npm test` passes in `server` and `client`
- [ ] `npm run lint` and `npm run build` pass in `client`
- [ ] `npm run check` passes in `server`
- [ ] `NODE_ENV=production`, real JWT secrets set
- [ ] `CLIENT_URL` matches the exact browser origin(s)
- [ ] HTTPS is enabled (required for the refresh cookie)
- [ ] Atlas IP allow-list updated for the new server IPs
- [ ] Azure Blob container reachable, or local media on a persistent disk
- [ ] Azure Communication Services sender verified
- [ ] `node src/scripts/verify-pipeline.js` succeeds on the target machine
- [ ] Database indexes synced (`syncIndexes`, see `docs/DATABASE.md`)
- [ ] Seeded admin password rotated

---

## 9. Backups

- **MongoDB**: Atlas backups (M10+) or `mongodump` on a schedule.
- **Media**: Azure Blob versioning/lifecycle rules, or a file-level backup of
  `server/uploads`.
- **Configuration**: keep `server/.env` in a secret manager (Azure Key Vault,
  GitHub Actions secrets) — never in the repository.
