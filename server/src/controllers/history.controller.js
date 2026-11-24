import { WatchHistory } from "../models/WatchHistory.js";
import { Video } from "../models/Video.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { buildPagination } from "../utils/pagination.js";

const VIDEO_FIELDS =
  "title slug thumbnailUrl posterUrl backdropUrl releaseYear genre duration rating contentType";

export const getHistory = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 24));

  const filter = { userId: req.userId };
  const [entries, total] = await Promise.all([
    WatchHistory.find(filter)
      .populate({ path: "videoId", select: VIDEO_FIELDS })
      .sort({ lastWatchedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    WatchHistory.countDocuments(filter),
  ]);

  const data = entries
    .filter((entry) => entry.videoId)
    .map((entry) => ({
      _id: entry._id,
      progress: entry.progress,
      duration: entry.duration,
      completed: entry.completed,
      lastWatchedAt: entry.lastWatchedAt,
      video: entry.videoId,
    }));

  res.status(200).json({
    success: true,
    message: "Watch history fetched successfully",
    count: data.length,
    data,
    pagination: buildPagination({ page, limit, total }),
  });
});

export const upsertHistory = asyncHandler(async (req, res) => {
  const { videoId, progress = 0, duration, completed } = req.validated.body;

  const video = await Video.findOne({ _id: videoId, published: true }).select("duration");
  if (!video) throw ApiError.notFound("Video not found", { code: "VIDEO_NOT_FOUND" });

  const totalDuration = Number(duration || video.duration || 0);
  const safeProgress = Math.min(Number(progress) || 0, totalDuration || Number(progress) || 0);
  const isCompleted =
    typeof completed === "boolean"
      ? completed
      : Boolean(totalDuration > 0 && safeProgress / totalDuration >= 0.95);

  const entry = await WatchHistory.findOneAndUpdate(
    { userId: req.userId, videoId },
    {
      $set: {
        progress: Math.round(safeProgress),
        duration: Math.round(totalDuration),
        completed: isCompleted,
        lastWatchedAt: new Date(),
      },
    },
    { returnDocument: "after", upsert: true, setDefaultsOnInsert: true }
  ).lean();

  res.status(200).json({
    success: true,
    message: "Watch progress saved",
    data: {
      videoId,
      progress: entry.progress,
      duration: entry.duration,
      completed: entry.completed,
      lastWatchedAt: entry.lastWatchedAt,
    },
  });
});

export const getHistoryForVideo = asyncHandler(async (req, res) => {
  const entry = await WatchHistory.findOne({
    userId: req.userId,
    videoId: req.params.videoId,
  }).lean();

  if (!entry) {
    return res.status(200).json({
      success: true,
      message: "No watch history for this video",
      data: null,
    });
  }

  res.status(200).json({
    success: true,
    message: "Watch history fetched",
    data: {
      progress: entry.progress,
      duration: entry.duration,
      completed: entry.completed,
      lastWatchedAt: entry.lastWatchedAt,
    },
  });
});

export const deleteHistoryEntry = asyncHandler(async (req, res) => {
  const { videoId } = req.params;
  const result = await WatchHistory.deleteOne({ userId: req.userId, videoId });
  if (result.deletedCount === 0) {
    throw ApiError.notFound("No watch history entry for that video");
  }
  res.status(200).json({ success: true, message: "Removed from watch history" });
});

export const clearHistory = asyncHandler(async (req, res) => {
  await WatchHistory.deleteMany({ userId: req.userId });
  res.status(200).json({ success: true, message: "Watch history cleared" });
});

export default {
  getHistory,
  upsertHistory,
  getHistoryForVideo,
  deleteHistoryEntry,
  clearHistory,
};
