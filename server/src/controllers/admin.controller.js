import fs from "node:fs/promises";
import path from "node:path";
import { Video } from "../models/Video.js";
import { User } from "../models/User.js";
import { WatchHistory } from "../models/WatchHistory.js";
import { QoeEvent } from "../models/QoeEvent.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { adminVideoCreateSchema, adminVideoUpdateSchema } from "../validators/schemas.js";
import { slugify, randomSuffix } from "../utils/slug.js";
import { env } from "../config/env.js";
import { ensureStorage, removeVideoStorage } from "../services/storage.service.js";
import { enqueueTranscode, queueStatus } from "../services/transcodeQueue.service.js";
import { buildPagination, escapeRegex } from "../utils/pagination.js";
import { ffmpegStatus } from "../services/transcode.service.js";

const ADMIN_LIST_FIELDS =
  "title slug description genre releaseYear duration rating contentType maturityRating cast tags thumbnailUrl posterUrl backdropUrl hlsMasterPlaylist availableQualities featured published views processingStatus processingProgress processingError storageProvider downloadable createdAt updatedAt";

function parseBoolean(value, fallback = false) {
  if (typeof value === "boolean") return value;
  if (value === "true") return true;
  if (value === "false") return false;
  return fallback;
}

function splitList(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== "string" || !value.trim()) return [];
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

async function uniqueSlug(title) {
  const base = slugify(title) || "untitled";
  let candidate = base;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const exists = await Video.exists({ slug: candidate });
    if (!exists) return candidate;
    candidate = `${base}-${randomSuffix(4)}`;
  }
  return `${base}-${Date.now()}`;
}

export const getDashboard = asyncHandler(async (_req, res) => {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [
    totalUsers,
    verifiedUsers,
    totalVideos,
    publishedVideos,
    processingVideos,
    failedVideos,
    viewsAgg,
    historyStats,
    plays,
    recentVideos,
    topVideos,
    recentSignups,
  ] = await Promise.all([
    User.countDocuments({}),
    User.countDocuments({ isEmailVerified: true }),
    Video.countDocuments({}),
    Video.countDocuments({ published: true }),
    Video.countDocuments({ processingStatus: { $in: ["pending", "processing"] } }),
    Video.countDocuments({ processingStatus: "failed" }),
    Video.aggregate([{ $group: { _id: null, views: { $sum: "$views" } } }]),
    WatchHistory.aggregate([
      {
        $group: {
          _id: null,
          entries: { $sum: 1 },
          completed: { $sum: { $cond: ["$completed", 1, 0] } },
          avgProgress: { $avg: "$progress" },
        },
      },
    ]),
    QoeEvent.countDocuments({ type: "playback_start", createdAt: { $gte: since } }),
    Video.find({})
      .sort({ createdAt: -1 })
      .limit(5)
      .select("title processingStatus processingProgress createdAt thumbnailUrl published")
      .lean(),
    Video.find({ published: true })
      .sort({ views: -1 })
      .limit(5)
      .select("title views genre thumbnailUrl")
      .lean(),
    User.find({ createdAt: { $gte: since } })
      .sort({ createdAt: -1 })
      .limit(5)
      .select("name email role createdAt")
      .lean(),
  ]);

  const history = historyStats[0] || { entries: 0, completed: 0, avgProgress: 0 };

  res.status(200).json({
    success: true,
    message: "Dashboard statistics fetched successfully",
    data: {
      users: { total: totalUsers, verified: verifiedUsers, newLast30Days: recentSignups.length },
      videos: {
        total: totalVideos,
        published: publishedVideos,
        processing: processingVideos,
        failed: failedVideos,
      },
      engagement: {
        views: viewsAgg[0]?.views || 0,
        playsLast30Days: plays,
        watchEntries: history.entries,
        completed: history.completed,
        completionRate: history.entries ? Math.round((history.completed / history.entries) * 100) : 0,
        averageProgressSeconds: Math.round(history.avgProgress || 0),
      },
      recentVideos,
      topVideos,
      recentSignups,
      system: {
        queue: queueStatus(),
        ...ffmpegStatus(),
      },
    },
  });
});

export const listVideos = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 20));
  const filter = {};

  if (req.query.search) {
    const regex = new RegExp(escapeRegex(req.query.search), "i");
    filter.$or = [{ title: regex }, { genre: regex }];
  }
  if (req.query.status) {
    if (req.query.status === "published") filter.published = true;
    else if (req.query.status === "draft") filter.published = false;
    else filter.processingStatus = req.query.status;
  }

  const [videos, total] = await Promise.all([
    Video.find(filter)
      .select(ADMIN_LIST_FIELDS)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Video.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    message: "Admin videos fetched successfully",
    count: videos.length,
    data: videos,
    pagination: buildPagination({ page, limit, total }),
  });
});

export const createVideo = asyncHandler(async (req, res) => {
  await ensureStorage();

  let payload;
  try {
    payload = adminVideoCreateSchema.parse(req.body || {});
  } catch (error) {
    // Remove the temporary upload if metadata validation fails.
    if (req.file?.path) await fs.rm(req.file.path, { force: true }).catch(() => {});
    throw error;
  }

  const slug = await uniqueSlug(payload.title);

  const video = await Video.create({
    title: payload.title,
    slug,
    description: payload.description,
    genre: payload.genre,
    contentType: payload.contentType,
    releaseYear: payload.releaseYear,
    rating: payload.rating ?? null,
    maturityRating: payload.maturityRating || "NR",
    featured: parseBoolean(payload.featured, false),
    published: false,
    downloadable: parseBoolean(payload.downloadable, false),
    cast: splitList(payload.cast),
    tags: splitList(payload.tags),
    duration: 0,
    processingStatus: req.file ? "pending" : "none",
    storageProvider: req.file ? env.storageProvider : "external",
  });

  if (req.file) {
    const originalDir = path.join(env.uploadsRoot, "originals", String(video._id));
    await fs.mkdir(originalDir, { recursive: true });
    const ext = path.extname(req.file.originalname || ".mp4").toLowerCase() || ".mp4";
    const destination = path.join(originalDir, `source${ext}`);

    try {
      await fs.rename(req.file.path, destination);
    } catch {
      await fs.copyFile(req.file.path, destination);
      await fs.rm(req.file.path, { force: true });
    }

    video.originalFilePath = destination;
    video.storageKey = String(video._id);
    video.processingStatus = "pending";
    await video.save();
    enqueueTranscode(video._id);
  } else {
    await video.save();
  }

  const created = await Video.findById(video._id).select(ADMIN_LIST_FIELDS).lean();

  res.status(201).json({
    success: true,
    message: req.file
      ? "Video uploaded. Transcoding has been queued."
      : "Video draft created. Upload a source file to enable streaming.",
    data: created,
  });
});

export const updateVideo = asyncHandler(async (req, res) => {
  const payload = adminVideoUpdateSchema.parse(req.body || {});
  const video = await Video.findById(req.params.id);

  if (!video) throw ApiError.notFound("Video not found", { code: "VIDEO_NOT_FOUND" });

  if (payload.published === true && video.processingStatus !== "ready") {
    throw new ApiError(409, "Transcode the video successfully before publishing it", {
      code: "VIDEO_NOT_READY",
    });
  }

  const updatable = [
    "title",
    "description",
    "genre",
    "contentType",
    "releaseYear",
    "rating",
    "maturityRating",
    "featured",
    "published",
    "downloadable",
    "cast",
    "tags",
  ];

  for (const field of updatable) {
    if (payload[field] !== undefined) video[field] = payload[field];
  }

  // Refresh the slug when a title change would otherwise leave a stale URL.
  if (payload.title && slugify(payload.title) !== video.slug && !(await Video.exists({ slug: slugify(payload.title), _id: { $ne: video._id } }))) {
    video.slug = slugify(payload.title);
  }

  await video.save();
  const updated = await Video.findById(video._id).select(ADMIN_LIST_FIELDS).lean();

  res.status(200).json({
    success: true,
    message: "Video updated successfully",
    data: updated,
  });
});

export const deleteVideo = asyncHandler(async (req, res) => {
  const video = await Video.findById(req.params.id).select("+originalFilePath");
  if (!video) throw ApiError.notFound("Video not found", { code: "VIDEO_NOT_FOUND" });

  await Promise.all([
    removeVideoStorage(video._id),
    User.updateMany({ watchlist: video._id }, { $pull: { watchlist: video._id } }),
    WatchHistory.deleteMany({ videoId: video._id }),
    QoeEvent.deleteMany({ videoId: video._id }),
  ]);

  await video.deleteOne();

  res.status(200).json({ success: true, message: "Video deleted successfully" });
});

export const publishVideo = asyncHandler(async (req, res) => {
  const video = await Video.findById(req.params.id);
  if (!video) throw ApiError.notFound("Video not found", { code: "VIDEO_NOT_FOUND" });

  const published = req.body?.published === undefined ? true : parseBoolean(req.body.published);

  if (published) {
    if (video.processingStatus !== "ready" || !video.hlsMasterPlaylist) {
      throw new ApiError(409, "Only successfully transcoded videos can be published", {
        code: "VIDEO_NOT_READY",
      });
    }
    video.published = true;
  } else {
    video.published = false;
  }

  await video.save();

  res.status(200).json({
    success: true,
    message: published ? "Video published" : "Video unpublished",
    data: { _id: video._id, published: video.published },
  });
});

export const retranscodeVideo = asyncHandler(async (req, res) => {
  const video = await Video.findById(req.params.id).select("+originalFilePath");
  if (!video) throw ApiError.notFound("Video not found", { code: "VIDEO_NOT_FOUND" });
  if (!video.originalFilePath) {
    throw ApiError.badRequest("This video has no uploaded source file to transcode", {
      code: "NO_SOURCE_FILE",
    });
  }

  video.processingStatus = "pending";
  video.processingError = "";
  video.processingProgress = 0;
  video.published = false;
  await video.save();

  enqueueTranscode(video._id);

  res.status(202).json({
    success: true,
    message: "Transcoding re-queued",
    data: { _id: video._id, processingStatus: video.processingStatus },
  });
});

export const getVideoAdmin = asyncHandler(async (req, res) => {
  const video = await Video.findById(req.params.id).select(ADMIN_LIST_FIELDS).lean();
  if (!video) throw ApiError.notFound("Video not found", { code: "VIDEO_NOT_FOUND" });
  res.status(200).json({ success: true, message: "Video fetched", data: video });
});

export const uploadDiagnostics = asyncHandler(async (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Upload configuration",
    data: {
      maxUploadMB: Math.round(env.uploadMaxBytes / (1024 * 1024)),
      allowedFormats: [".mp4", ".mkv", ".mov", ".webm", ".avi", ".m4v"],
      storageProvider: env.storageProvider,
      ...ffmpegStatus(),
    },
  });
});

/**
 * Accounts overview for the admin console: who is watching, whether they are
 * verified and which role they hold.
 */
export const listUsers = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 20));
  const filter = {};

  if (req.query.search) {
    const regex = new RegExp(escapeRegex(req.query.search), "i");
    filter.$or = [{ name: regex }, { email: regex }];
  }
  if (req.query.role === "user" || req.query.role === "admin") filter.role = req.query.role;
  if (req.query.verified === "true") filter.isEmailVerified = true;
  if (req.query.verified === "false") filter.isEmailVerified = false;

  const [users, total] = await Promise.all([
    User.find(filter)
      .select("name email role isEmailVerified profiles createdAt lastLoginAt")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    message: "Admin users fetched successfully",
    count: users.length,
    data: users.map((user) => ({
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
      isEmailVerified: user.isEmailVerified,
      profiles: (user.profiles || []).map((profile) => ({
        id: String(profile._id),
        name: profile.name,
        isKids: Boolean(profile.isKids),
        maturityLimit: profile.maturityLimit || "all",
        hasPin: Boolean(profile.hasPin),
      })),
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
    })),
    pagination: buildPagination({ page, limit, total }),
  });
});

/**
 * Updates an account's role or verification state. An administrator can never
 * demote their own account, which keeps the console from locking everyone out.
 */
export const updateUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound("User not found", { code: "USER_NOT_FOUND" });

  const role = req.body?.role;
  if (role !== undefined) {
    if (role !== "user" && role !== "admin") {
      throw ApiError.badRequest("Role must be either user or admin");
    }
    if (String(user._id) === String(req.userId) && role !== "admin") {
      throw ApiError.badRequest("You cannot remove your own administrator role");
    }
    user.role = role;
  }

  if (req.body?.isEmailVerified !== undefined) {
    user.isEmailVerified = Boolean(req.body.isEmailVerified);
  }

  await user.save();

  res.status(200).json({
    success: true,
    message: "User updated successfully",
    data: {
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
      isEmailVerified: user.isEmailVerified,
    },
  });
});

export default {
  getDashboard,
  listVideos,
  createVideo,
  updateVideo,
  deleteVideo,
  publishVideo,
  retranscodeVideo,
  getVideoAdmin,
  uploadDiagnostics,
  listUsers,
  updateUser,
};
