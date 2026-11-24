# FFmpeg / HLS

StreamX transcodes uploads into an adaptive HLS ladder with FFmpeg. Only
CPU encoding is used — no GPU or hardware encoder is required.

---

## 1. Where FFmpeg comes from

`server/src/services/transcode.service.js` resolves the binaries in this order:

1. `FFMPEG_PATH` / `FFPROBE_PATH` from the environment.
2. `tools/ffmpeg/bin/ffmpeg.exe` and `tools/ffmpeg/bin/ffprobe.exe` relative to
   the repository root (the bundled build).
3. `ffmpeg` / `ffprobe` on `PATH`.

Bare command names are resolved against `PATH` (including `PATHEXT` on
Windows), so a missing binary is reported **before** a job is queued instead
of failing mid-encode.

```powershell
cd server
node --input-type=module -e "import { ffmpegStatus } from './src/services/transcode.service.js'; console.log(ffmpegStatus())"
```

```json
{ "available": true, "ffmpeg": "D:\\streamx\\StreamX\\tools\\ffmpeg\\bin\\ffmpeg.exe" }
```

---

## 2. Installing FFmpeg manually

Download a **gyan.dev "essentials"** build (CPU only, ~90 MB) and either:

- drop `ffmpeg.exe` and `ffprobe.exe` into `tools/ffmpeg/bin/`, or
- install it system-wide and add the folder to `PATH`, or
- set explicit paths in `server/.env`:

  ```dotenv
  FFMPEG_PATH=C:\ffmpeg\bin\ffmpeg.exe
  FFPROBE_PATH=C:\ffmpeg\bin\ffprobe.exe
  ```

Verify:

```powershell
ffmpeg -version
ffprobe -version
```

---

## 3. The ladder

| Rendition | Video bitrate | Max rate | Buffer | Audio | Bandwidth (master) |
| --- | --- | --- | --- | --- | --- |
| 360p | 800k | 900k | 1200k | 96k | 950 000 |
| 480p | 1400k | 1600k | 2100k | 128k | 1 650 000 |
| 720p | 2800k | 3200k | 4200k | 128k | 3 200 000 |

Rules applied by `chooseRenditions(sourceHeight)`:

- Renditions **above** the source height are skipped — the ladder never
  upscales.
- A source shorter than 360p produces a single rendition at the source height
  (minimum 144p, default 240p).
- The master playlist lists renditions from highest to lowest bandwidth.
- Segment length is `HLS_SEGMENT_TIME` seconds (default 6) with forced key
  frames so ABR switches are clean.

Codec settings: `libx264`, `-preset veryfast`, `-profile:v main`, `-crf 22`,
`yuv420p`, AAC-LC stereo 48 kHz. Sources without an audio track are encoded
with `-an` instead of failing.

---

## 4. Output layout

```
server/uploads/
├── media/<videoId>/
│   ├── master.m3u8
│   ├── poster.jpg
│   ├── thumbnail.jpg
│   ├── backdrop.jpg
│   ├── 360p/index.m3u8, segment_000.ts, …
│   ├── 480p/index.m3u8, segment_000.ts, …
│   └── 720p/index.m3u8, segment_000.ts, …
├── originals/<videoId>/source.mp4
├── public/<videoId>/poster.jpg, thumbnail.jpg
└── tmp/                         ← multer staging area
```

Only `/media/public` is exposed as a static directory. HLS playlists and
segments are streamed through the authorised API routes so drafts stay
private.

---

## 5. Verifying the pipeline

```powershell
cd server
node src/scripts/verify-pipeline.js
```

The script generates a short 720p clip with FFmpeg's `lavfi` filters, runs it
through the production transcode service and prints the resulting master
playlist, renditions, progress callbacks and generated file count. It cleans up
after itself and needs no database.

Expected output:

```json
{
  "qualities": ["720p", "480p", "360p"],
  "progressSteps": [5, 33, 57, 80, 92],
  "posterExists": true,
  "thumbnailExists": true
}
```

---

## 6. The transcode queue

`server/src/services/transcodeQueue.service.js` is a deliberately small
in-process queue:

- one FFmpeg job at a time (CPU friendly on a laptop),
- the HTTP upload response returns immediately with `201`,
- `Video.processingStatus` moves `pending → processing → ready | failed`,
- `Video.processingProgress` is updated as renditions complete,
- `Video.processingError` stores the failure reason.

Because jobs are not persisted, a server restart loses queued work. Failed
videos can be re-queued from the admin dashboard (`POST
/api/admin/videos/:id/retranscode`).

For a production deployment with multiple instances, replace this module with a
persistent queue (BullMQ + Redis, or a containerised worker) — the service
interface (`enqueueTranscode`, `queueStatus`) stays the same.

---

## 7. Playback

The player (`client/src/components/VideoPlayer.jsx`) uses **hls.js** when the
browser cannot play HLS natively (Chrome/Edge/Firefox) and falls back to the
native `video` element on Safari.

```
GET /api/stream/:videoId                 → manifest (qualities, subtitles, resume)
GET /api/stream/:videoId/master.m3u8     → master playlist
GET /api/stream/:videoId/720p/index.m3u8 → rendition playlist
GET /api/stream/:videoId/720p/segment_000.ts
```

Quality switching uses `hls.js`'s level API; the selected level is reported to
the analytics endpoint as a `quality_change` event.

---

## 8. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `FFmpeg is not available…` (code `FFMPEG_NOT_FOUND`) | No binary found. | Install FFmpeg or set `FFMPEG_PATH`/`FFPROBE_PATH`. |
| `The uploaded file does not contain a video stream` | Audio-only or corrupt upload. | Upload a real video file. |
| `Could not determine the duration of the source video` | FFprobe returned no duration. | Re-encode the source (variable frame rate files sometimes need `-fflags +genpts`). |
| `ffmpeg exited with code 1` | Unsupported codec or profile. | Convert the source to H.264/AAC first. |
| Playback shows `VIDEO_NOT_READY` | Transcode failed or is still running. | Check the admin dashboard, then re-transcode. |
| Segments return `MEDIA_NOT_FOUND` | Storage was cleaned up. | Re-transcode the video. |
| Transcode is very slow | CPU-only encoding of a long file. | Shorten the source, lower `HLS_SEGMENT_TIME` expectations, or use a dedicated worker. |
