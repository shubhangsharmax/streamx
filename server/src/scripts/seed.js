/**
 * StreamX database seed.
 *
 * Usage:
 *   npm run seed                 (metadata + locally generated demo HLS)
 *   npm run seed -- --skip-media (metadata only; faster)
 *   npm run seed -- --force-media (re-encode even when playlists exist)
 *
 * Locally generated clips are short demo reels produced with FFmpeg's lavfi
 * sources. They exercise the real upload/transcode/HLS pipeline without
 * requiring any external media or cloud credentials.
 */
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { connectDB, disconnectDB } from "../config/db.js";
import { env, validateEnv } from "../config/env.js";
import { User } from "../models/User.js";
import { Video } from "../models/Video.js";
import { hashPassword } from "../services/auth.service.js";
import { ensureStorage, fileExists, resolveMediaPath } from "../services/storage.service.js";
import { resolveBinary, probeVideo, transcodeVideo } from "../services/transcode.service.js";
import { slugify } from "../utils/slug.js";

const args = new Set(process.argv.slice(2));
const SKIP_MEDIA = args.has("--skip-media") || process.env.SEED_SKIP_MEDIA === "true";
const FORCE_MEDIA = args.has("--force-media");

const IMAGE = (id, params) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&${params}`;

/**
 * Deterministic id for a seeded title.
 *
 * Re-seeding the same catalogue keeps the same media folder, so existing HLS
 * renditions are reused instead of being re-encoded.
 */
function stableVideoId(slug) {
  const hash = crypto.createHash("sha256").update(`streamx-seed:${slug}`).digest("hex");
  return new mongoose.Types.ObjectId(hash.slice(0, 24));
}

const CATALOGUE = [
  {
    title: "The Dark Horizon",
    description:
      "A disgraced intelligence officer is pulled back into service when a signal from the edge of the Arctic reveals a conspiracy that reaches the highest levels of power. Time is running out, and the horizon is closing in.",
    genre: "Action",
    releaseYear: 2026,
    rating: 8.6,
    featured: true,
    maturityRating: "PG-13",
    cast: ["Mara Voss", "Elias Kane", "Nadia Rahman"],
    tags: ["thriller", "conspiracy", "arctic"],
    posterId: "1489599849927-2ee91cede3ba",
    backdropId: "1519608487953-e999c86e7455",
    colors: ["0x0a0a0c", "0x7a0d14"],
  },
  {
    title: "Into The Unknown",
    description:
      "Two explorers leave the last mapped valley behind and discover a world that rewrites everything they believed about the planet — and about each other.",
    genre: "Adventure",
    releaseYear: 2025,
    rating: 8.1,
    maturityRating: "PG",
    cast: ["Iris Bennett", "Theo Marchand"],
    tags: ["expedition", "wilderness"],
    posterId: "1500534314209-a25ddb2bd429",
    backdropId: "1470770841072-f978cf4d019e",
    colors: ["0x07110d", "0x1f6f4a"],
  },
  {
    title: "The Last Journey",
    description:
      "An ageing train driver takes one final route across the country, carrying three strangers whose lives quietly collide before the last station.",
    genre: "Drama",
    releaseYear: 2026,
    rating: 7.9,
    maturityRating: "PG-13",
    cast: ["Arun Mehta", "Sofia Lindqvist", "Grace Okafor"],
    tags: ["emotional", "road-trip"],
    posterId: "1485846234645-a62644f84728",
    backdropId: "1500530855697-b586d89ba3ee",
    colors: ["0x0d0d10", "0x3a3a4a"],
  },
  {
    title: "Beyond The Stars",
    description:
      "When the first deep-space relay goes silent, a small repair crew is sent to bring it back online — and finds a message that was never meant for humanity.",
    genre: "Sci-Fi",
    releaseYear: 2025,
    rating: 8.4,
    maturityRating: "PG-13",
    cast: ["Kenji Mori", "Ava Sterling", "Luis Ferreira"],
    tags: ["space", "first-contact"],
    posterId: "1446776811953-b23d57bd21aa",
    backdropId: "1462331940025-496dfbfc7564",
    colors: ["0x05060d", "0x2b3c8a"],
  },
  {
    title: "Crimson Protocol",
    description:
      "A cyber-security analyst uncovers a dormant protocol that can shut down a city's infrastructure. To stop it, she has to trust the person who wrote it.",
    genre: "Thriller",
    releaseYear: 2026,
    rating: 8.0,
    maturityRating: "TV-MA",
    cast: ["Hana Petrov", "Marcus Reed"],
    tags: ["cyber", "conspiracy"],
    posterId: "1518770660439-4636190af475",
    backdropId: "1550745165-9bc0b252726f",
    colors: ["0x0c0608", "0x8f1220"],
  },
  {
    title: "Echoes of Tomorrow",
    description:
      "A research team begins receiving recordings from thirty years in the future. Each message is a warning, and each warning arrives one day too late.",
    genre: "Sci-Fi",
    contentType: "series",
    releaseYear: 2025,
    rating: 7.7,
    maturityRating: "TV-14",
    cast: ["Noor Hassan", "Peter Lind", "Yara Suleiman"],
    tags: ["time", "series", "mystery"],
    posterId: "1534447677768-be436bb09401",
    backdropId: "1465101046530-73398c7f28ca",
    colors: ["0x060a12", "0x356b8a"],
  },
  {
    title: "The Silent Peak",
    description:
      "A mountain rescue team returns to a summit that claimed four climbers a decade ago. The mountain has been waiting for them.",
    genre: "Mystery",
    releaseYear: 2024,
    rating: 7.5,
    maturityRating: "TV-14",
    cast: ["Elena Duarte", "Ben Whitaker"],
    tags: ["mystery", "survival"],
    posterId: "1454496522488-7a8e488e8606",
    backdropId: "1464822759023-fed622ff2c3b",
    colors: ["0x0a0c0e", "0x5c6b7a"],
  },
  {
    title: "Neon Requiem",
    description:
      "In a rain-soaked megacity, a detective hunts a killer who leaves no evidence except perfectly composed music. Every clue is a movement in a larger score.",
    genre: "Crime",
    contentType: "series",
    releaseYear: 2026,
    rating: 8.2,
    maturityRating: "TV-MA",
    cast: ["Ren Takahashi", "Mila Kovac", "Andre Silva"],
    tags: ["crime", "neo-noir", "series"],
    posterId: "1519608487953-e999c86e7455",
    backdropId: "1542204165-65bf26472b9b",
    colors: ["0x08060b", "0x6a1460"],
  },
];

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) return resolve();
      reject(new Error(`${command} failed (${code}): ${stderr.slice(-400)}`));
    });
  });
}

/**
 * Reads the sidecar manifest written next to a generated HLS ladder.
 *
 * It lets the seed restore duration, renditions and source metadata when the
 * encoded files are still on disk but the database is empty (for example after
 * restarting the in-memory development server). Older ladders without a
 * manifest are reconstructed from the master playlist itself.
 */
async function readManifest(videoId) {
  try {
    const raw = await fs.readFile(resolveMediaPath(videoId, "manifest.json"), "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") return parsed;
  } catch {
    // Fall through to the master playlist fallback below.
  }

  try {
    const master = await fs.readFile(resolveMediaPath(videoId, "master.m3u8"), "utf8");
    const qualities = [];
    const lines = master.split(/\r?\n/);

    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index].trim();
      if (!line.startsWith("#EXT-X-STREAM-INF:")) continue;

      const attributes = line.slice("#EXT-X-STREAM-INF:".length);
      const bandwidth = Number(attributes.match(/BANDWIDTH=(\d+)/)?.[1] || 0);
      const resolution = attributes.match(/RESOLUTION=(\d+)x(\d+)/);
      const name = attributes.match(/NAME="([^"]+)"/)?.[1];
      const uri = lines
        .slice(index + 1)
        .find((candidate) => candidate.trim() && !candidate.trim().startsWith("#"));

      if (!resolution || !uri) continue;

      qualities.push({
        label: name || `${resolution[2]}p`,
        height: Number(resolution[2]),
        bandwidth,
        playlist: `/api/stream/${videoId}/${uri.trim()}`,
      });
    }

    if (qualities.length === 0) return null;

    qualities.sort((a, b) => a.height - b.height);

    return {
      videoId: String(videoId),
      qualities,
      hlsMasterPlaylist: `/api/stream/${videoId}/master.m3u8`,
      storageProvider: "local",
    };
  } catch {
    return null;
  }
}

async function generateDemoSource(ffmpeg, entry, targetPath) {
  const title = entry.title.toUpperCase().replace(/[^A-Z0-9 ]/g, "");
  const [c0, c1] = entry.colors;
  const font = "C\\:/Windows/Fonts/arialbd.ttf";
  const filter = [
    "drawtext=fontfile='" + font + "'",
    `text='${title}'`,
    "fontcolor=white",
    "fontsize=72",
    "x=(w-text_w)/2",
    "y=(h-text_h)/2",
    "alpha=0.92",
    "shadowcolor=black@0.6",
    "shadowx=3",
    "shadowy=3",
  ].join(":");

  await fs.mkdir(path.dirname(targetPath), { recursive: true });

  await run(ffmpeg, [
    "-y",
    "-f",
    "lavfi",
    "-i",
    `gradients=s=1280x720:c0=${c0}:c1=${c1}:n=2:speed=0.03:d=30`,
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=196:sample_rate=48000:duration=30",
    "-vf",
    filter,
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "20",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "128k",
    "-shortest",
    targetPath,
  ]);
}

async function seedAdmin(log) {
  const isProduction = env.isProduction;
  const email = (process.env.ADMIN_EMAIL || (isProduction ? "" : "admin@streamx.dev")).toLowerCase();
  const password = process.env.ADMIN_PASSWORD || (isProduction ? "" : "StreamX@2026");

  if (!email || !password) {
    log("Admin seed skipped: set ADMIN_EMAIL and ADMIN_PASSWORD to create an administrator.");
    return;
  }
  if (password.length < 8) {
    throw new Error("ADMIN_PASSWORD must be at least 8 characters");
  }

  const existing = await User.findOne({ email });
  if (existing) {
    existing.role = "admin";
    existing.isEmailVerified = true;
    if (process.env.ADMIN_RESET_PASSWORD === "true") {
      existing.passwordHash = await hashPassword(password);
    }
    await existing.save();
    log(`Administrator ready: ${email}`);
    return;
  }

  await User.create({
    name: "StreamX Admin",
    email,
    passwordHash: await hashPassword(password),
    role: "admin",
    isEmailVerified: true,
  });
  log(`Administrator created: ${email}`);
}

async function seedDemoUser(log) {
  if (env.isProduction) return;
  const email = "demo@streamx.dev";
  const existing = await User.findOne({ email });
  if (existing) {
    log("Demo viewer ready: demo@streamx.dev");
    return;
  }
  await User.create({
    name: "Demo Viewer",
    email,
    passwordHash: await hashPassword("Demo@2026"),
    role: "user",
    isEmailVerified: true,
  });
  log("Demo viewer created: demo@streamx.dev / Demo@2026");
}

/**
 * Seeds the database.
 *
 * @param {{ disconnect?: boolean }} options
 *   `disconnect: false` keeps the mongoose connection open, which the local
 *   in-memory development server needs because the API shares it.
 */
export async function runSeed({ disconnect = true } = {}) {
  validateEnv({ logger: console });
  await connectDB({ logger: console });
  await ensureStorage();

  const log = (message) => console.log(`[seed] ${message}`);

  await seedAdmin(log);
  await seedDemoUser(log);

  let ffmpeg = null;
  if (!SKIP_MEDIA) {
    try {
      ffmpeg = await resolveBinary([
        env.ffmpegPath,
        path.join(env.serverRoot, "..", "tools", "ffmpeg", "bin", "ffmpeg.exe"),
        "ffmpeg",
      ]);
      log(`FFmpeg found: ${ffmpeg}`);
    } catch {
      log("FFmpeg not found. Seeding metadata only; run again after installing FFmpeg to add streams.");
    }
  }

  for (const entry of CATALOGUE) {
    const slug = slugify(entry.title);
    const posterUrl = IMAGE(entry.posterId, "w=600&h=900");
    const backdropUrl = IMAGE(entry.backdropId, "w=1920&h=1080");
    const thumbnailUrl = IMAGE(entry.backdropId, "w=900&h=506");

    let video = await Video.findOne({ slug }).select("+originalFilePath");
    if (!video) {
      video = new Video({
        _id: stableVideoId(slug),
        title: entry.title,
        slug,
        description: entry.description,
        genre: entry.genre,
        contentType: entry.contentType || "movie",
        releaseYear: entry.releaseYear,
        rating: entry.rating,
        maturityRating: entry.maturityRating,
        cast: entry.cast,
        tags: entry.tags,
        posterUrl,
        backdropUrl,
        thumbnailUrl,
        published: false,
        featured: Boolean(entry.featured),
        downloadable: true,
        storageProvider: "local",
      });
      await video.save();
      log(`Created "${entry.title}"`);
    } else {
      log(`Updating "${entry.title}"`);
      Object.assign(video, {
        description: entry.description,
        genre: entry.genre,
        contentType: entry.contentType || "movie",
        releaseYear: entry.releaseYear,
        rating: entry.rating,
        maturityRating: entry.maturityRating,
        cast: entry.cast,
        tags: entry.tags,
        featured: Boolean(entry.featured),
      });
      await video.save();
    }

    if (!ffmpeg) {
      if (!video.hlsMasterPlaylist) {
        video.processingStatus = "none";
        log(`  • No media (FFmpeg unavailable). "${entry.title}" remains a draft.`);
      }
      await video.save();
      continue;
    }

    const masterPath = resolveMediaPath(video._id, "master.m3u8");
    const hasMedia = await fileExists(masterPath);

    if (hasMedia && !FORCE_MEDIA) {
      // The ladder already exists on disk (for example after a restart against
      // a fresh database), so restore the metadata from the sidecar manifest
      // instead of encoding the source again.
      const manifest = await readManifest(video._id);
      video.processingStatus = "ready";
      video.processingProgress = 100;
      video.processingError = "";
      video.hlsMasterPlaylist = manifest?.hlsMasterPlaylist || `/api/stream/${video._id}/master.m3u8`;
      video.availableQualities = manifest?.qualities?.length ? manifest.qualities : video.availableQualities;
      video.storageProvider = manifest?.storageProvider || "local";
      if (manifest?.duration) video.duration = manifest.duration;
      if (manifest?.sourceMetadata) video.sourceMetadata = manifest.sourceMetadata;

      // Ladders created before the sidecar manifest existed still need a
      // duration, so probe the original source when the manifest has none.
      if (!video.duration) {
        const existingSource = path.join(
          env.uploadsRoot,
          "originals",
          String(video._id),
          "source.mp4"
        );
        if (await fileExists(existingSource)) {
          try {
            const metadata = await probeVideo(existingSource);
            video.duration = Math.round(metadata.duration || 0);
            video.sourceMetadata = {
              width: metadata.width,
              height: metadata.height,
              videoCodec: metadata.videoCodec,
              audioCodec: metadata.audioCodec,
              bitrate: metadata.bitrate,
              sizeBytes: metadata.sizeBytes,
            };
          } catch {
            // Keep the duration at zero; the stream still plays.
          }
        }
      }

      video.published = true;
      await video.save();
      log(`  • Existing HLS kept for "${entry.title}"`);
      continue;
    }

    const sourceDir = path.join(env.uploadsRoot, "originals", String(video._id));
    const sourcePath = path.join(sourceDir, "source.mp4");
    if (!(await fileExists(sourcePath))) {
      log(`  • Generating demo source for "${entry.title}"...`);
      await generateDemoSource(ffmpeg, entry, sourcePath);
    }
    log(`  • Transcoding "${entry.title}" to 360p/480p/720p HLS...`);
    video.originalFilePath = sourcePath;
    await video.save();

    const result = await transcodeVideo(video, {
      sourcePath,
      onProgress: (progress, extra) => {
        if (progress % 30 === 0) log(`    – ${progress}%`);
        void extra;
      },
    });

    // Curated artwork keeps the marketing UI premium; the generated frames are
    // still available at uploads/media/<id>/poster.jpg for pipeline testing.
    await Video.updateOne(
      { _id: video._id },
      {
        $set: {
          hlsMasterPlaylist: result.hlsMasterPlaylist,
          availableQualities: result.qualities,
          storageProvider: result.storageProvider,
          duration: result.duration,
          processingStatus: "ready",
          processingProgress: 100,
          processingError: "",
          sourceMetadata: {
            width: result.metadata.width,
            height: result.metadata.height,
            videoCodec: result.metadata.videoCodec,
            audioCodec: result.metadata.audioCodec,
            bitrate: result.metadata.bitrate,
            sizeBytes: result.metadata.sizeBytes,
          },
          published: true,
          posterUrl,
          backdropUrl,
          thumbnailUrl,
        },
      }
    );
    log(`  • "${entry.title}" is ready to stream`);
  }

  const counts = {
    videos: await Video.countDocuments({}),
    published: await Video.countDocuments({ published: true }),
    users: await User.countDocuments({}),
  };
  log(`Done. Videos: ${counts.videos} (${counts.published} published). Users: ${counts.users}.`);
  if (!env.isProduction) {
    log("Admin login: admin@streamx.dev / StreamX@2026 (change this before deploying)");
    log("Demo login : demo@streamx.dev / Demo@2026");
  }
  log(`Email provider: ${process.env.AZURE_EMAIL_CONNECTION_STRING ? "azure" : "development console fallback"}`);

  if (disconnect) await disconnectDB();
}

// Only run automatically when the file is executed directly (`npm run seed`).
// Other tools (for example the local in-memory development server) import
// `runSeed()` and control the lifecycle themselves.
const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  runSeed().catch(async (error) => {
    console.error("[seed] Failed:", error.message);
    await disconnectDB().catch(() => {});
    process.exit(1);
  });
}
