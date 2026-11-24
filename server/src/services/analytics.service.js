import mongoose from "mongoose";
import { QoeEvent } from "../models/QoeEvent.js";
import { WatchHistory } from "../models/WatchHistory.js";
import { Video } from "../models/Video.js";

function rangeStart(days) {
  return new Date(Date.now() - Math.max(1, Math.min(90, days)) * 24 * 60 * 60 * 1000);
}

/**
 * Aggregates QoE events + watch history into dashboard-friendly metrics.
 * No personally identifying information is collected or returned.
 */
export async function getQoeMetrics({ days = 30 } = {}) {
  const since = rangeStart(days);

  const [eventTotals, daily, qualityDistribution, topVideos, history, recentErrors] =
    await Promise.all([
      QoeEvent.aggregate([
        { $match: { createdAt: { $gte: since } } },
        {
          $group: {
            _id: "$type",
            count: { $sum: 1 },
            avgBuffer: { $avg: "$bufferDuration" },
          },
        },
      ]),
      QoeEvent.aggregate([
        { $match: { createdAt: { $gte: since }, type: "playback_start" } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            plays: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      QoeEvent.aggregate([
        { $match: { createdAt: { $gte: since }, quality: { $nin: ["", null] } } },
        { $group: { _id: "$quality", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      QoeEvent.aggregate([
        { $match: { createdAt: { $gte: since }, type: "playback_start" } },
        { $group: { _id: "$videoId", plays: { $sum: 1 } } },
        { $sort: { plays: -1 } },
        { $limit: 8 },
        {
          $lookup: {
            from: "videos",
            localField: "_id",
            foreignField: "_id",
            as: "video",
            pipeline: [{ $project: { title: 1, genre: 1, thumbnailUrl: 1, views: 1 } }],
          },
        },
        { $unwind: { path: "$video", preserveNullAndEmptyArrays: true } },
      ]),
      WatchHistory.aggregate([
        { $match: { lastWatchedAt: { $gte: since } } },
        {
          $group: {
            _id: null,
            entries: { $sum: 1 },
            completed: { $sum: { $cond: ["$completed", 1, 0] } },
            avgProgress: { $avg: "$progress" },
            totalSeconds: { $sum: "$progress" },
          },
        },
      ]),
      QoeEvent.find({ createdAt: { $gte: since }, type: "playback_error" })
        .sort({ createdAt: -1 })
        .limit(10)
        .select("videoId message quality createdAt")
        .lean(),
    ]);

  const totals = Object.fromEntries(eventTotals.map((item) => [item._id, item.count]));
  const starts = totals.playback_start || 0;
  const completes = totals.playback_complete || 0;
  const failures = totals.playback_error || 0;
  const bufferStarts = totals.buffer_start || 0;
  const bufferedSeconds = eventTotals.find((item) => item._id === "buffer_end")?.avgBuffer || 0;
  const historyStats = history[0] || { entries: 0, completed: 0, avgProgress: 0, totalSeconds: 0 };

  return {
    range: { days, since },
    plays: {
      starts,
      completes,
      failures,
      bufferStarts,
    },
    completionRate: starts ? Math.round((completes / starts) * 100) : 0,
    failureRate: starts ? Number(((failures / starts) * 100).toFixed(2)) : 0,
    bufferingPerPlay: starts ? Number((bufferStarts / starts).toFixed(2)) : 0,
    averageBufferSeconds: Math.round(bufferedSeconds || 0),
    averageWatchSeconds: Math.round(historyStats.avgProgress || 0),
    watchEntries: historyStats.entries,
    completedEntries: historyStats.completed,
    historyCompletionRate: historyStats.entries
      ? Math.round((historyStats.completed / historyStats.entries) * 100)
      : 0,
    dailyPlays: daily.map((item) => ({ date: item._id, plays: item.plays })),
    qualityDistribution: qualityDistribution.map((item) => ({
      quality: item._id,
      count: item.count,
    })),
    mostWatched: topVideos.map((item) => ({
      videoId: item._id,
      plays: item.plays,
      title: item.video?.title || "Deleted video",
      genre: item.video?.genre || "",
      thumbnailUrl: item.video?.thumbnailUrl || "",
      views: item.video?.views || 0,
    })),
    recentErrors: recentErrors.map((item) => ({
      videoId: item.videoId,
      quality: item.quality,
      message: item.message,
      createdAt: item.createdAt,
    })),
  };
}

export async function recordEvent({ videoId, userId, sessionId, type, position, duration, quality, bufferDuration, message }) {
  await QoeEvent.create({
    videoId: new mongoose.Types.ObjectId(videoId),
    userId: userId || null,
    sessionId,
    type,
    position: position || 0,
    duration: duration || 0,
    quality: quality || "",
    bufferDuration: bufferDuration || 0,
    message: message || "",
  });

  if (type === "playback_start") {
    await Video.updateOne(
      { _id: videoId },
      { $inc: { views: 1, trendingScore: 1 } }
    );
  }
}

export default { getQoeMetrics, recordEvent };
