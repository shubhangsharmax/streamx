# Local tooling

This folder holds **optional, re-downloadable developer tools**. It is
git-ignored on purpose — the bundled FFmpeg build is several hundred
megabytes and does not belong in the repository history.

## FFmpeg

StreamX needs FFmpeg and FFprobe to transcode uploads into the
360p / 480p / 720p HLS ladder.

The server resolves the binaries automatically in this order:

1. `FFMPEG_PATH` / `FFPROBE_PATH` from `server/.env`
2. `tools/ffmpeg/bin/ffmpeg.exe` (Windows, this folder)
3. `ffmpeg` / `ffprobe` on the system `PATH`

### Installing it locally

**Windows (PowerShell)** — download a build from
<https://www.gyan.dev/ffmpeg/builds/> (`ffmpeg-release-essentials.zip`),
extract it so that `tools/ffmpeg/bin/ffmpeg.exe` and
`tools/ffmpeg/bin/ffprobe.exe` exist, and run:

```powershell
cd server
node src/scripts/verify-pipeline.js
```

The script prints the resolved paths and transcodes a short sample into a
real HLS ladder, so you can confirm the installation before uploading
anything.

**Any platform** — install FFmpeg with your package manager
(`winget install Gyan.FFmpeg`, `brew install ffmpeg`, `apt install ffmpeg`)
and make sure `ffmpeg` and `ffprobe` are on the `PATH`.

See [`docs/FFMPEG.md`](../docs/FFMPEG.md) for the full reference.
