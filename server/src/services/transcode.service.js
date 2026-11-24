import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import path from "node:path";
import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";
import { logger } from "../utils/logger.js";
import {
  ensureStorage,
  isAzureEnabled,
  publishPublicAsset,
  resolveMediaPath,
  uploadHlsDirectory,
} from "./storage.service.js";

const RENDITION_PRESETS = [
  { height: 360, videoBitrate: "800k", maxrate: "900k", bufsize: "1200k", audioBitrate: "96k", bandwidth: 950_000 },
  { height: 480, videoBitrate: "1400k", maxrate: "1600k", bufsize: "2100k", audioBitrate: "128k", bandwidth: 1_650_000 },
  { height: 720, videoBitrate: "2800k", maxrate: "3200k", bufsize: "4200k", audioBitrate: "128k", bandwidth: 3_200_000 },
];

const FFMPEG_CANDIDATES = [
  env.ffmpegPath,
  path.join(env.serverRoot, "..", "tools", "ffmpeg", "bin", "ffmpeg.exe"),
  "ffmpeg",
];

const FFPROBE_CANDIDATES = [
  env.ffprobePath,
  path.join(env.serverRoot, "..", "tools", "ffmpeg", "bin", "ffprobe.exe"),
  "ffprobe",
];

/**
 * Resolves a bare command name (for example "ffmpeg") against PATH so a
 * missing binary is detected before a job is queued instead of failing with
 * an opaque spawn error halfway through an encode.
 */
async function commandOnPath(command) {
  const directories = (process.env.PATH || "").split(path.delimiter).filter(Boolean);
  const extensions =
    process.platform === "win32"
      ? (process.env.PATHEXT || ".COM;.EXE;.BAT;.CMD").split(";").filter(Boolean)
      : [""];

  for (const directory of directories) {
    for (const extension of extensions) {
      const fullPath = path.join(directory, `${command}${extension}`);
      try {
        await fs.access(fullPath, fsConstants.X_OK);
        return true;
      } catch {
        // Keep looking.
      }
    }
  }
  return false;
}

async function isExecutable(candidate) {
  if (!candidate) return false;
  if (candidate.includes(path.sep) || candidate.endsWith(".exe")) {
    try {
      await fs.access(candidate, fsConstants.X_OK);
      return true;
    } catch {
      return false;
    }
  }
  return commandOnPath(candidate);
}

export async function resolveBinary(candidates) {
  for (const candidate of candidates) {
    if (await isExecutable(candidate)) return candidate;
  }
  throw ApiError.badRequest(
    "FFmpeg is not available. Install FFmpeg and set FFMPEG_PATH/FFPROBE_PATH in server/.env, " +
      "or place it in tools/ffmpeg/bin. See docs/FFMPEG.md.",
    { code: "FFMPEG_NOT_FOUND" }
  );
}

function runProcess(command, args, { onStderr } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true });
    let stderr = "";
    let stdout = "";

    child.stdout?.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr?.on("data", (chunk) => {
      const text = chunk.toString();
      stderr += text;
      if (onStderr) onStderr(text);
    });
    child.on("error", (error) => {
      reject(new Error(`Unable to run ${command}: ${error.message}`));
    });
    child.on("close", (code) => {
      if (code === 0) return resolve({ stdout, stderr });
      const tail = stderr.split(/\r?\n/).filter(Boolean).slice(-6).join(" | ");
      return reject(new Error(`${path.basename(command)} exited with code ${code}: ${tail}`));
    });
  });
}

/**
 * Inspect a source video with FFprobe and return normalized metadata.
 */
export async function probeVideo(inputPath) {
  const ffprobe = await resolveBinary(FFPROBE_CANDIDATES);
  const { stdout } = await runProcess(ffprobe, [
    "-v",
    "error",
    "-print_format",
    "json",
    "-show_format",
    "-show_streams",
    inputPath,
  ]);

  let parsed;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    throw new Error("FFprobe returned unreadable metadata for this file");
  }

  const videoStream = (parsed.streams || []).find((stream) => stream.codec_type === "video");
  const audioStream = (parsed.streams || []).find((stream) => stream.codec_type === "audio");

  if (!videoStream) {
    throw ApiError.badRequest("The uploaded file does not contain a video stream", {
      code: "NO_VIDEO_STREAM",
    });
  }

  return {
    duration: Number(parsed.format?.duration || videoStream.duration || 0),
    width: Number(videoStream.width || 0),
    height: Number(videoStream.height || 0),
    videoCodec: videoStream.codec_name || "unknown",
    audioCodec: audioStream?.codec_name || null,
    hasAudio: Boolean(audioStream),
    bitrate: Number(parsed.format?.bit_rate || 0),
    sizeBytes: Number(parsed.format?.size || 0),
  };
}

function chooseRenditions(sourceHeight) {
  const available = RENDITION_PRESETS.filter((preset) => preset.height <= sourceHeight);
  if (available.length > 0) return available;

  // Source is smaller than 360p: transcode a single rendition at source height.
  const height = Math.max(144, Math.min(360, Math.floor(sourceHeight / 2) * 2 || 240));
  return [
    {
      height,
      videoBitrate: "600k",
      maxrate: "700k",
      bufsize: "900k",
      audioBitrate: "96k",
      bandwidth: 750_000,
    },
  ];
}

function readableTitle(title = "") {
  return title.replace(/["\\]/g, "");
}

/**
 * Transcodes a source file into an HLS ladder and publishes the assets.
 * Updates the Video document through the supplied callback.
 */
export async function transcodeVideo(video, { onProgress = async () => {}, sourcePath } = {}) {
  const ffmpeg = await resolveBinary(FFMPEG_CANDIDATES);
  await ensureStorage();

  const videoId = String(video._id);
  const inputPath = sourcePath || video.originalFilePath;
  if (!inputPath) throw new Error("Source video path is missing");

  const outputDir = path.join(env.uploadsRoot, "media", videoId);
  await fs.rm(outputDir, { recursive: true, force: true });
  await fs.mkdir(outputDir, { recursive: true });

  const metadata = await probeVideo(inputPath);
  if (!metadata.duration || metadata.duration < 1) {
    throw new Error("Could not determine the duration of the source video");
  }

  const renditions = chooseRenditions(metadata.height || 360);
  await onProgress(5, { metadata });

  const qualityEntries = [];

  for (let index = 0; index < renditions.length; index += 1) {
    const rendition = renditions[index];
    const label = `${rendition.height}p`;
    const renditionDir = path.join(outputDir, label);
    await fs.mkdir(renditionDir, { recursive: true });

    const args = [
      "-y",
      "-i",
      inputPath,
      "-vf",
      `scale=-2:${rendition.height}:flags=lanczos`,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-profile:v",
      "main",
      "-crf",
      "22",
      "-maxrate",
      rendition.maxrate,
      "-bufsize",
      rendition.bufsize,
      "-g",
      String(env.hlsSegmentTime * 8),
      "-keyint_min",
      String(env.hlsSegmentTime * 8),
      "-sc_threshold",
      "0",
      "-force_key_frames",
      `expr:gte(t,n_forced*${env.hlsSegmentTime})`,
    ];

    if (metadata.hasAudio) {
      args.push("-c:a", "aac", "-b:a", rendition.audioBitrate, "-ac", "2", "-ar", "48000");
    } else {
      args.push("-an");
    }

    args.push(
      "-f",
      "hls",
      "-hls_time",
      String(env.hlsSegmentTime),
      "-hls_playlist_type",
      "vod",
      "-hls_flags",
      "independent_segments",
      "-hls_segment_filename",
      path.join(renditionDir, "segment_%03d.ts"),
      path.join(renditionDir, "index.m3u8")
    );

    logger.info(`[transcode] ${videoId} -> ${label}`);
    await runProcess(ffmpeg, args);

    qualityEntries.push({
      label,
      height: rendition.height,
      bandwidth: rendition.bandwidth,
      playlist: `/api/stream/${videoId}/${label}/index.m3u8`,
      localPath: `${label}/index.m3u8`,
    });

    await onProgress(10 + Math.round(((index + 1) / renditions.length) * 70), {
      metadata,
      quality: label,
    });
  }

  // Master playlist lists the renditions from highest to lowest bitrate so
  // players that ignore adaptivity still start with a good quality.
  const masterLines = ["#EXTM3U", "#EXT-X-VERSION:3"];
  for (const quality of [...qualityEntries].sort((a, b) => b.bandwidth - a.bandwidth)) {
    const width = Math.round((quality.height * 16) / 9 / 2) * 2;
    masterLines.push(
      `#EXT-X-STREAM-INF:BANDWIDTH=${quality.bandwidth},RESOLUTION=${width}x${quality.height},NAME="${quality.label}"`,
      `${quality.label}/index.m3u8`
    );
  }
  const masterPath = path.join(outputDir, "master.m3u8");
  await fs.writeFile(masterPath, `${masterLines.join("\n")}\n`, "utf8");

  // Poster + thumbnail frames extracted from the source.
  const seekTime = Math.min(5, Math.max(1, Math.floor(metadata.duration / 3)));
  const posterLocal = path.join(outputDir, "poster.jpg");
  const thumbnailLocal = path.join(outputDir, "thumbnail.jpg");
  const backdropLocal = path.join(outputDir, "backdrop.jpg");

  try {
    await runProcess(ffmpeg, [
      "-y",
      "-ss",
      String(seekTime),
      "-i",
      inputPath,
      "-frames:v",
      "1",
      "-vf",
      "scale=1280:-2",
      "-q:v",
      "3",
      posterLocal,
    ]);
    await runProcess(ffmpeg, [
      "-y",
      "-ss",
      String(seekTime),
      "-i",
      inputPath,
      "-frames:v",
      "1",
      "-vf",
      "scale=640:-2",
      "-q:v",
      "4",
      thumbnailLocal,
    ]);
    await runProcess(ffmpeg, [
      "-y",
      "-ss",
      String(seekTime),
      "-i",
      inputPath,
      "-frames:v",
      "1",
      "-vf",
      "scale=1920:-2",
      "-q:v",
      "3",
      backdropLocal,
    ]);
  } catch (error) {
    logger.warn(`[transcode] Thumbnail generation failed for ${videoId}: ${error.message}`);
  }

  await onProgress(92, { metadata, qualities: qualityEntries });

  let hlsMasterPlaylist = `/api/stream/${videoId}/master.m3u8`;
  let storageProvider = "local";
  let qualities = qualityEntries.map(({ localPath, ...quality }) => quality);
  let posterUrl = "";
  let thumbnailUrl = "";
  let backdropUrl = "";

  if (isAzureEnabled()) {
    const uploaded = await uploadHlsDirectory(videoId, outputDir);
    hlsMasterPlaylist = uploaded.masterUrl;
    storageProvider = "azure";
    qualities = qualityEntries.map(({ localPath, ...quality }) => ({
      ...quality,
      playlist: `${uploaded.baseUrl}/${localPath}`,
    }));

    try {
      posterUrl = await publishPublicAsset(videoId, "poster.jpg", posterLocal);
      thumbnailUrl = await publishPublicAsset(videoId, "thumbnail.jpg", thumbnailLocal);
      backdropUrl = await publishPublicAsset(videoId, "backdrop.jpg", backdropLocal);
    } catch (error) {
      logger.warn(`[transcode] Public asset upload failed for ${videoId}: ${error.message}`);
    }
  } else {
    posterUrl = await publishPublicAsset(videoId, "poster.jpg", posterLocal);
    thumbnailUrl = await publishPublicAsset(videoId, "thumbnail.jpg", thumbnailLocal);
    backdropUrl = await publishPublicAsset(videoId, "backdrop.jpg", backdropLocal);
  }

  // A small sidecar keeps the generated ladder self-describing, so a later
  // run can restore the database fields without transcoding the source again.
  await fs.writeFile(
    path.join(outputDir, "manifest.json"),
    JSON.stringify(
      {
        videoId,
        duration: Math.round(metadata.duration),
        qualities,
        hlsMasterPlaylist,
        storageProvider,
        posterUrl,
        thumbnailUrl,
        backdropUrl,
        sourceMetadata: {
          width: metadata.width,
          height: metadata.height,
          videoCodec: metadata.videoCodec,
          audioCodec: metadata.audioCodec,
          bitrate: metadata.bitrate,
          sizeBytes: metadata.sizeBytes,
        },
        createdAt: new Date().toISOString(),
      },
      null,
      2
    ),
    "utf8"
  );

  return {
    metadata,
    qualities,
    hlsMasterPlaylist,
    storageProvider,
    posterUrl,
    thumbnailUrl,
    backdropUrl,
    duration: Math.round(metadata.duration),
    title: readableTitle(video.title),
  };
}

export function ffmpegStatus() {
  return {
    ffmpegPath: env.ffmpegPath,
    ffprobePath: env.ffprobePath,
    mediaStorageProvider: env.storageProvider,
  };
}

// Resolve the on-disk HLS directory for a local video.
export function hlsFileFor(videoId, relativePath) {
  return resolveMediaPath(videoId, relativePath);
}

export default { transcodeVideo, probeVideo, resolveBinary, ffmpegStatus };
