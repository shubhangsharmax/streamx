import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

import { Video } from "../src/models/Video.js";
import { enqueueTranscode, queueStatus } from "../src/services/transcodeQueue.service.js";
import { resolveBinary } from "../src/services/transcode.service.js";
import { env } from "../src/config/env.js";

/**
 * End-to-end coverage for the FFmpeg pipeline.
 *
 * The queue re-reads the video document from MongoDB, so it has to ask for the
 * hidden `originalFilePath` field explicitly — a regression that is invisible
 * until a real upload is transcoded.
 */

let mongo;

const FFMPEG_CANDIDATES = [
  process.env.FFMPEG_PATH,
  path.join(env.serverRoot, "..", "tools", "ffmpeg", "bin", "ffmpeg.exe"),
  "ffmpeg",
].filter(Boolean);

// FFmpeg is resolved at collection time (top-level await) so `it.skipIf` can
// decide whether the pipeline test is runnable before the hooks execute.
let ffmpeg = null;
try {
  ffmpeg = await resolveBinary(FFMPEG_CANDIDATES);
} catch {
  ffmpeg = null;
}

function run(binary, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { windowsHide: true });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${binary} exited with code ${code}\n${stderr.slice(-800)}`));
    });
  });
}

async function generateSource(target) {
  await fs.mkdir(path.dirname(target), { recursive: true });
  await run(ffmpeg, [
    "-y",
    "-f",
    "lavfi",
    "-i",
    "color=c=0x101828:s=640x360:d=6",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:sample_rate=48000:duration=6",
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-shortest",
    target,
  ]);
}

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
}, 180_000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
  await fs.rm(path.join(env.serverRoot, "tmp", "test-media"), { recursive: true, force: true }).catch(() => {});
});

describe("transcoding queue", () => {
  it.skipIf(!ffmpeg)("transcodes an uploaded source into a playable HLS ladder", async () => {
    const sourcePath = path.join(env.serverRoot, "tmp", "test-media", "originals", "source.mp4");
    await generateSource(sourcePath);

    const video = await Video.create({
      title: "Queue Source Test",
      slug: "queue-source-test",
      description: "Uploaded through the admin pipeline during the automated test run.",
      genre: "Documentary",
      contentType: "movie",
      releaseYear: 2026,
      published: false,
      processingStatus: "pending",
    });

    // `originalFilePath` is stored with select: false, exactly like a real upload.
    await Video.updateOne({ _id: video._id }, { $set: { originalFilePath: sourcePath } });

    enqueueTranscode(video._id);

    const deadline = Date.now() + 90_000;
    let current = null;
    while (Date.now() < deadline) {
      current = await Video.findById(video._id);
      if (["ready", "failed"].includes(current.processingStatus)) break;
      await new Promise((resolve) => setTimeout(resolve, 400));
    }

    expect(current?.processingError).toBe("");
    expect(current?.processingStatus).toBe("ready");
    expect(current?.processingProgress).toBe(100);
    expect(current?.availableQualities.map((quality) => quality.label)).toContain("360p");
    expect(current?.hlsMasterPlaylist).toContain(`/api/stream/${current._id}/master.m3u8`);
    expect(current?.duration).toBeGreaterThan(1);

    const mediaDir = path.join(env.uploadsRoot, "media", String(video._id));
    await expect(fs.stat(path.join(mediaDir, "master.m3u8"))).resolves.toBeTruthy();
    await expect(fs.stat(path.join(mediaDir, "360p", "index.m3u8"))).resolves.toBeTruthy();

    const master = await fs.readFile(path.join(mediaDir, "master.m3u8"), "utf8");
    expect(master).toContain("#EXTM3U");
    expect(master).toContain("360p/index.m3u8");

    expect(queueStatus().waiting).toBe(0);

    await Video.deleteOne({ _id: video._id });
    await fs.rm(mediaDir, { recursive: true, force: true }).catch(() => {});
  }, 150_000);
});
