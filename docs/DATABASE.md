# Database schema

MongoDB via Mongoose 9. Models live in `server/src/models/`.

---

## `User` — `users`

| Field | Type | Rules |
| --- | --- | --- |
| `name` | String | required, 2–80 chars, trimmed |
| `email` | String | required, unique, lowercase, E-mail regex |
| `passwordHash` | String | required, `select: false` (never returned by default) |
| `role` | String | `user` \| `admin`, default `user` |
| `isEmailVerified` | Boolean | default `false` |
| `profileImage` | String | default `""` |
| `watchlist` | ObjectId[] | refs `Video` |
| `refreshTokens` | Sub-document[] | `select: false` — see below |
| `lastLoginAt` | Date | — |
| `createdAt` / `updatedAt` | Date | automatic timestamps |

Refresh token entry: `{ hash (sha256), expiresAt, createdAt, userAgent }`.
Only the hash is stored, so a database leak cannot be replayed against the API.

Indexes: `email` (unique), `role`.

Instance method `pruneRefreshTokens()` removes expired entries.

---

## `Video` — `videos`

| Field | Type | Rules |
| --- | --- | --- |
| `title` | String | required, ≤ 160 chars |
| `slug` | String | required, unique, lowercase |
| `description` | String | required, ≤ 3000 chars |
| `genre` | String | required, indexed |
| `contentType` | String | `movie` \| `series`, default `movie` |
| `releaseYear` | Number | required, 1888–2100 |
| `duration` | Number | seconds, default `0` |
| `rating` | Number | 0–10, default `null` |
| `maturityRating` | String | `G`, `PG`, `PG-13`, `R`, `TV-14`, `TV-MA`, `NR` |
| `cast` | String[] | — |
| `tags` | String[] | — |
| `thumbnailUrl` / `posterUrl` / `backdropUrl` | String | artwork URLs |
| `videoUrl` | String | external/external download URL |
| `hlsMasterPlaylist` | String | master playlist path or blob URL |
| `availableQualities` | Sub-document[] | `{ label, height, bandwidth, playlist }` |
| `subtitles` | Sub-document[] | `{ lang, label, url, default }` |
| `featured` | Boolean | default `false`, indexed |
| `published` | Boolean | default `false`, indexed |
| `downloadable` | Boolean | default `false` |
| `views` | Number | default `0` |
| `trendingScore` | Number | default `0`, indexed |
| `processingStatus` | String | `none` \| `pending` \| `processing` \| `ready` \| `failed` |
| `processingProgress` | Number | 0–100 |
| `processingError` | String | last failure message (`select: false` from public queries) |
| `storageProvider` | String | `local` \| `azure` \| `external` |
| `storageKey` | String | storage folder key |
| `originalFilePath` | String | `select: false` — server-side path only |
| `sourceMetadata` | Object | width, height, codecs, bitrate, size |

Virtuals: `durationLabel` (`"1h 30m"`), `year` (alias of `releaseYear`).

Indexes: `slug` (unique), `genre`, `contentType`, `releaseYear`, `featured`,
`published`, `trendingScore`, `processingStatus`,
`{ published, createdAt }`, `{ published, genre, releaseYear }` and a text index
on title/description/genre/tags.

---

## `Otp` — `otps`

| Field | Type | Rules |
| --- | --- | --- |
| `email` | String | required, lowercase, indexed |
| `purpose` | String | `verify_email` \| `password_reset` |
| `hashedOtp` | String | sha256 hash of the 6-digit code |
| `expiresAt` | Date | TTL index — MongoDB removes expired documents |
| `attempts` | Number | default `0`, max 5 before the code locks |
| `consumedAt` | Date | set when the code is used |
| `lastSentAt` | Date | drives the 60-second resend cooldown |

Indexes: `email`, `{ expiresAt }` (TTL, `expireAfterSeconds: 0`),
`{ email, purpose, createdAt }`.

---

## `WatchHistory` — `watchhistories`

| Field | Type | Rules |
| --- | --- | --- |
| `userId` | ObjectId | ref `User`, required |
| `videoId` | ObjectId | ref `Video`, required |
| `progress` | Number | seconds watched, min 0 |
| `duration` | Number | total seconds, min 0 |
| `completed` | Boolean | default `false` |
| `lastWatchedAt` | Date | default now, indexed |

Indexes: `{ userId, videoId }` **unique** (one row per user/title),
`{ userId, lastWatchedAt }`.

---

## `QoeEvent` — `qoeevents`

| Field | Type | Rules |
| --- | --- | --- |
| `videoId` | ObjectId | ref `Video`, required |
| `userId` | ObjectId | ref `User`, optional (anonymous events allowed) |
| `sessionId` | String | client-generated playback session id |
| `type` | String | `playback_start`, `playback_pause`, `playback_complete`, `buffer_start`, `buffer_end`, `playback_error`, `quality_change`, `progress`, `seek` |
| `position` | Number | playback position in seconds |
| `duration` | Number | title duration in seconds |
| `quality` | String | e.g. `720p` |
| `bufferDuration` | Number | stall duration in seconds |
| `message` | String | error text for `playback_error` |

No personally identifying information is stored beyond the optional user id;
the aggregation layer never returns it.

---

## Relationships

```
User ──< WatchHistory >── Video
 │                          ▲
 └──< QoeEvent >───────────┘
User.watchlist ──────────> Video
```

Deleting a video removes its watchlist references, history rows and QoE events
(`admin.controller.js → deleteVideo`).

---

## Index management

Development builds indexes automatically (`autoIndex: !env.isProduction`).
For production, create them once during deployment:

```powershell
cd server
node --input-type=module -e "import { connectDB } from './src/config/db.js'; import { User } from './src/models/User.js'; import { Video } from './src/models/Video.js'; import { Otp } from './src/models/Otp.js'; import { WatchHistory } from './src/models/WatchHistory.js'; import { QoeEvent } from './src/models/QoeEvent.js'; const c = await connectDB(); for (const m of [User, Video, Otp, WatchHistory, QoeEvent]) { await m.syncIndexes(); } console.log('indexes synced'); await c.close();"
```
