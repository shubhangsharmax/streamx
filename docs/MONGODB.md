# MongoDB / MongoDB Atlas

StreamX uses MongoDB through Mongoose 9. Both Atlas (recommended) and a local
`mongod` work — the application only needs a standard connection string.

---

## 1. Atlas cluster (free M0 tier is enough)

1. Sign in at <https://cloud.mongodb.com> and create a free **M0** cluster
   (AWS / Google Cloud, any region close to you).
2. **Database Access** → *Add New Database User*:
   - Authentication method: *Password*
   - Username: e.g. `streamx`
   - Password: choose a password and **write it down** — Atlas only shows it
     once.
   - Database User Privileges: *Read and write to any database*.
3. **Network Access** → *Add IP Address*:
   - Add your current public IP (find it with `curl https://api.ipify.org`),
     or `0.0.0.0/0` to allow any address (development only).
   - Wait until the entry shows status **Active**.
4. **Deployments** → *Database* → copy the connection string.
5. Replace `<dbuser>`, `<password>` and the database name in
   `server/.env`:

   ```dotenv
   MONGODB_URI=mongodb+srv://streamx:<password>@cluster0.<id>.mongodb.net/streamx?retryWrites=true&w=majority
   ```

### Password characters that break the URI

If the password contains `@ : / ? # [ ] %`, it **must** be percent-encoded or
MongoDB will mis-parse the string. The most common mistake is an unescaped
`@`:

```
mongodb+srv://<user>:<p@ss>@<cluster>.mongodb.net/streamx    ❌ two @ characters
mongodb+srv://<user>:<p%40ss>@<cluster>.mongodb.net/streamx  ✅
```

(The angle brackets mark placeholders; they are not part of the real URI.)

`server/src/config/db.js` contains `normalizeMongoUri()`, which rebuilds the
URI with properly encoded credentials (it uses the **last** `@` as the
separator). It repairs the common cases automatically, but encoding the
password correctly in Atlas's own copy button is still the best practice.

---

## 2. Local MongoDB

```powershell
winget install MongoDB.Server
```

Then either run the service or start it manually:

```powershell
mongod --dbpath C:\data\db --bind_ip 127.0.0.1
```

and point the API at it:

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/streamx
```

No authentication is required for a local instance, but create a user anyway
if the port is reachable from the network.

---

## 3. Verify the connection

```powershell
cd server
node --input-type=module -e "import { connectDB } from './src/config/db.js'; connectDB().then(c => { console.log('OK', c.name); process.exit(0); }).catch(e => { console.error('FAIL', e.message); process.exit(1); })"
```

Or start the API and call the health endpoint:

```powershell
curl.exe -s http://localhost:5000/api/health
```

A healthy response looks like:

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "database": { "status": "connected", "readyState": 1, "name": "streamx" }
  }
}
```

---

## 4. Error decoder

| Message | Meaning | Fix |
| --- | --- | --- |
| `MongoDB Atlas refused the connection. Add this machine's public IP…` | The Atlas IP allow-list does not contain this machine. | Add the public IP shown by `curl https://api.ipify.org`. |
| `ssl3_read_bytes:tlsv1 alert internal error` | Same root cause, surfaced by the TLS handshake. Atlas terminates the handshake for unknown source addresses. | Fix the allow-list entry and wait ~1 minute. |
| `MongoServerError: Authentication failed` | Wrong username/password, or the user was not granted read/write. | Recreate the database user in the **same project** as the cluster. |
| `Invalid connection string` | The URI contains an unescaped `@` or other reserved character. | Percent-encode the password (see above). |
| `Operation \`videos.find()\` buffering timed out after 10000ms` | The database is unreachable — the API keeps running and reports `503` on `/api/health`. | Check the allow-list, then restart the API. |
| `ECONNREFUSED 127.0.0.1:27017` | No local MongoDB running. | Start `mongod`. |

---

## 5. Collections created by StreamX

| Collection | Model | Purpose |
| --- | --- | --- |
| `users` | `User` | Accounts, roles, watchlist, hashed refresh tokens |
| `videos` | `Video` | Catalogue, media metadata, processing state |
| `otps` | `Otp` | Hashed one-time codes (TTL index) |
| `watchhistories` | `WatchHistory` | Resume positions and completion flags |
| `qoeevents` | `QoeEvent` | Playback telemetry for the analytics dashboard |

Indexes are created automatically in development (`autoIndex: true`) and should
be managed by the deployment pipeline in production. See `docs/DATABASE.md` for
the full schema.

---

## 6. Atlas configuration tips

- **Free-tier performance**: the shared M0 cluster limits connections to ~100.
  The API uses a connection pool of 10 (`maxPoolSize`), so it fits comfortably.
- **Enable backup** (M10+) if you care about the seeded catalogue.
- **IP allow-list maintenance**: every new network needs a new entry. For a
  laptop that changes networks often, `0.0.0.0/0` is the pragmatic development
  choice — tighten it before deploying.
