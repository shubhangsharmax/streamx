/**
 * Standalone FFmpeg pipeline check.
 *
 * Generates a short source clip with FFmpeg's lavfi filters and runs it
 * through the real transcode service. This does not require MongoDB.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { env } from "../config/env.js";
import { transcodeVideo } from "../services/transcode.service.js";

const ffmpeg = path.join(env.serverRoot, "..", "tools", "ffmpeg", "bin", "ffmpeg.exe");
const workDir = path.join(env.uploadsRoot, "tmp", "pipeline-check");
const sourcePath = path.join(workDir, "source.mp4");
const videoId = `pipeline-check-${Date.now()}`;

function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpeg, args, { windowsHide: true });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited ${code}: ${stderr.split("\n").slice(-6).join(" | ")}`));
    });
  });
}

await fs.mkdir(workDir, { recursive: true });

await run([
  "-y",
  "-f",
  "lavfi",
  "-i",
  "testsrc2=size=1280x720:rate=25:duration=8",
  "-f",
  "lavfi",
  "-i",
  "sine=frequency=440:duration=8",
  "-c:v",
  "libx264",
  "-preset",
  "veryfast",
  "-pix_fmt",
  "yuv420p",
  "-c:a",
  "aac",
  "-shortest",
  sourcePath,
]);

const video = { _id: videoId, originalFilePath: sourcePath };
const progress = [];
await transcodeVideo(video, {
  sourcePath,
  onProgress: async (value) => progress.push(value),
});

const outputDir = path.join(env.uploadsRoot, "media", videoId);
const master = path.join(outputDir, "master.m3u8");
const masterContent = await fs.readFile(master, "utf8");
const qualities = masterContent
  .split("\n")
  .filter((line) => line.startsWith("#EXT-X-STREAM-INF"))
  .map((line) => line.match(/NAME="([^"]+)"/)?.[1]);

const files = await fs.readdir(outputDir, { recursive: true });

console.log(JSON.stringify({
  masterPlaylist: masterContent,
  qualities,
  progressSteps: progress,
  generatedFiles: files.length,
  posterExists: await fs.stat(path.join(outputDir, "poster.jpg")).then(() => true).catch(() => false),
  thumbnailExists: await fs.stat(path.join(outputDir, "thumbnail.jpg")).then(() => true).catch(() => false),
}, null, 2));

await fs.rm(path.join(env.uploadsRoot, "media", videoId), { recursive: true, force: true });
await fs.rm(workDir, { recursive: true, force: true });
