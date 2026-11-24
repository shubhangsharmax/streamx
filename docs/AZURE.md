# Azure integration

StreamX supports two optional Azure services. Both are **off by default** —
the application is fully functional without them.

| Service | Purpose | Enabled by |
| --- | --- | --- |
| Azure Blob Storage | Stores the HLS ladder, posters and thumbnails | `MEDIA_STORAGE_PROVIDER=azure` |
| Azure Communication Services | Delivers OTP emails | `AZURE_EMAIL_CONNECTION_STRING` + `AZURE_EMAIL_SENDER` |

> No Azure credentials were available in this workspace, so these paths are
> implemented and guarded but were **not** verified against a live tenant.
> Both fail loudly (HTTP 502 / `AZURE_NOT_CONFIGURED`) rather than pretending
> to succeed.

---

## 1. Blob Storage

### 1.1 Create the account and container

1. Azure portal → **Storage accounts** → *Create*.
   - Region close to the API, **Standard** performance, **Hot** access tier.
   - Redundancy: LRS is enough for development.
2. **Access keys** → copy the **connection string** (key 1).
3. **Containers** → *Create* → name, e.g. `streamx-media`.
   - Public access level: **Private** (the API streams the media itself).

### 1.2 Configure the API

```dotenv
MEDIA_STORAGE_PROVIDER=azure
AZURE_STORAGE_CONNECTION_STRING=DefaultEndpointsProtocol=https;AccountName=streamxmedia;AccountKey=xxxx==;EndpointSuffix=core.windows.net
AZURE_STORAGE_CONTAINER=streamx-media
```

The container is created automatically on the first upload if it does not
exist.

### 1.3 What changes

| Behaviour | Local | Azure |
| --- | --- | --- |
| HLS output | `server/uploads/media/<id>/` | blobs under `media/<id>/` |
| Master playlist URL | `/api/stream/<id>/master.m3u8` | `https://<account>.blob.core.windows.net/streamx-media/media/<id>/master.m3u8` |
| Playlist request | API streams the file | API issues a `302` redirect to the blob |
| Poster / thumbnail | `/media/public/<id>/…` | blob URL |
| Deleting a video | folders are removed | blobs with the `media/<id>/` prefix are deleted |

Blob responses are uploaded with the correct content type and cache headers
(`max-age=30` for `.m3u8`, one year immutable for segments).

### 1.4 Optional: front the container with a CDN

Point a CDN endpoint at the storage account, then set the container's blob
endpoint to the CDN host. The API stores whatever URL it generates, so this is
a storage-account-level change — no code change required.

### 1.5 Using a managed identity instead of a connection string

The current implementation reads a connection string. For a managed identity,
replace `getBlobContainerClient()` in
`server/src/services/storage.service.js` with
`new BlobServiceClient(new DefaultAzureCredential())` and grant the identity
*Storage Blob Data Contributor* on the container.

---

## 2. Communication Services (email)

### 2.1 Create the resource

1. Azure portal → **Communication Services** → *Create*.
2. Open the resource → **Getting started** → **Email** → *Add a domain*.
   - Use a domain you own and add the required DNS records (SPF, DKIM, CNAME)
     or verify `donotreply@<domain>.azurecomm.net` for development.
3. **Email** → *Add From Address* (e.g. `DoNotReply@streamx.example.com`).

### 2.2 Configure the API

```dotenv
AZURE_EMAIL_CONNECTION_STRING=endpoint=https://<resource>.communication.azure.com/;accesskey=<key>
AZURE_EMAIL_SENDER=DoNotReply@streamx.example.com
```

Copy the connection string from *Communication Services → Keys*.

### 2.3 Behaviour

`server/src/services/email.service.js` builds a branded HTML + plain-text
message containing the 6-digit code, sends it through `@azure/communication-email`
and reports:

```json
"emailDelivery": {
  "provider": "azure",
  "delivered": true,
  "expiresInSeconds": 600,
  "cooldownSeconds": 60
}
```

If the provider rejects the message, the API returns `502 OTP_DELIVERY_FAILED`
and the account is **not** marked as verified — the user can retry.

### 2.4 Development fallback

With no Azure configuration the code is:

- printed to the API console, and
- appended to `server/tmp/dev-emails.log`.

`GET /api/health` then reports
`services.email.provider = "development-console"` and
`configured: false`.

Setting `EXPOSE_DEV_OTP=true` additionally returns the code in the API
response. `env.js` ignores that flag when `NODE_ENV=production`.

---

## 3. Cost control

| Resource | Free tier | Typical cost driver |
| --- | --- | --- |
| Blob Storage | 5 GB / 12 months | egress traffic (video playback) |
| Communication Services | 100 emails/month free | number of OTP emails |
| Cosmos DB (not used) | — | — |

The seed generates short demo clips (a few MB each), so a development account
stays inside the free tier.

---

## 4. Verification checklist

```powershell
cd server
node --input-type=module -e "import { emailDeliveryStatus } from './src/services/email.service.js'; console.log(emailDeliveryStatus())"
curl.exe -s http://localhost:5000/api/health
```

Expected with Azure configured:

```json
"services": {
  "email": { "provider": "azure", "configured": true },
  "storage": { "provider": "azure", "azureConfigured": true }
}
```

Then register a new account and confirm the email arrives, and upload a video
and confirm the admin dashboard shows a blob URL in the master playlist field.
