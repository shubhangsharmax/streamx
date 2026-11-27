import path from "node:path";
import { Video } from "../models/Video.js";
import { WatchHistory } from "../models/WatchHistory.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { env } from "../config/env.js";
import { isRatingAllowed } from "../utils/maturity.js";
import {
  fileExists,
  isAzureEnabled,
  mediaContentType,
  resolveMediaPath,
} from "../services/storage.service.js";

const PLAYABLE_STATUSES = new Set(["ready"]);
const SAFE_SEGMENT = /^[A-Za-z0-9._-]+\.(m3u8|ts|m4s|vtt|jpg|jpeg|png)$/;

// StreamX ships a 360p / 480p / 720p ladder only. The cap is enforced here so
// a mis-stored catalogue entry can never expose a higher rendition.
const MAX_STREAM_HEIGHT = 720;

function canAccess(video, req) {
  return video.published || req.user?.role === "admin";
}

async function loadPlayableVideo(id, req) {
  const video = await Video.findById(id).select(
    "+originalFilePath title slug description duration hlsMasterPlaylist availableQualities subtitles posterUrl backdropUrl thumbnailUrl downloadable storageProvider processingStatus published maturityRating"
  );

  if (!video) throw ApiError.notFound("Video not found", { code: "VIDEO_NOT_FOUND" });
  if (!canAccess(video, req)) {
    throw ApiError.notFound("Video not found", { code: "VIDEO_NOT_FOUND" });
  }

  // Parental controls: a profile may not play a title above its limit.
  if (req.user?.role !== "admin" && !isRatingAllowed(video.maturityRating, req.maturityLimit)) {
    throw new ApiError(403, "This title is not available for the active profile", {
      code: "MATURITY_RESTRICTED",
      details: [{ field: "maturityRating", message: video.maturityRating || "NR" }],
    });
  }

  return video;
}

export function assertPlayable(video) {
  if (!PLAYABLE_STATUSES.has(video.processingStatus) || !video.hlsMasterPlaylist) {
    throw new ApiError(409, "This video is still being prepared for streaming", {
      code: "VIDEO_NOT_READY",
      details: [{ field: "processingStatus", message: video.processingStatus || "none" }],
    });
  }
}

function absoluteUrl(req, maybeRelative) {
  if (!maybeRelative) return "";
  if (/^https?:\/\//i.test(maybeRelative)) return maybeRelative;
  return `${req.protocol}://${req.get("host")}${maybeRelative}`;
}

function withAbsoluteQualities(req, video) {
  return (video.availableQualities || [])
    .filter((quality) => Number(quality.height) <= MAX_STREAM_HEIGHT)
    .map((quality) => ({
      label: quality.label,
      height: quality.height,
      bandwidth: quality.bandwidth,
      playlist: absoluteUrl(req, quality.playlist),
    }));
}

/**
 * Playback manifest consumed by the frontend player.
 */
export const getStreamInfo = asyncHandler(async (req, res) => {
  const video = await loadPlayableVideo(req.params.videoId, req);
  assertPlayable(video);

  let resume = null;
  if (req.userId) {
    const history = await WatchHistory.findOne({
      userId: req.userId,
      videoId: video._id,
    }).lean();
    if (history && !history.completed && history.progress > 5) {
      resume = {
        position: history.progress,
        duration: history.duration,
        percentage: history.duration ? Math.min(100, Math.round((history.progress / history.duration) * 100)) : 0,
      };
    }
  }

  res.status(200).json({
    success: true,
    message: "Stream information fetched successfully",
    data: {
      videoId: String(video._id),
      title: video.title,
      description: video.description,
      duration: video.duration,
      masterPlaylist: absoluteUrl(req, video.hlsMasterPlaylist),
      qualities: withAbsoluteQualities(req, video),
      subtitles: (video.subtitles || []).map((subtitle) => {
        const value = typeof subtitle.toObject === "function" ? subtitle.toObject() : subtitle;
        return { ...value, url: absoluteUrl(req, value.url) };
      }),
      poster: absoluteUrl(req, video.posterUrl),
      storageProvider: video.storageProvider,
      downloadable: Boolean(video.downloadable),
      maxQuality: "720p",
      maturityRating: video.maturityRating || "NR",
      resume,
    },
  });
});

/**
 * Serves the HLS master playlist. Azure deployments redirect to the blob URL.
 */
export const getMasterPlaylist = asyncHandler(async (req, res) => {
  const video = await loadPlayableVideo(req.params.videoId, req);
  assertPlayable(video);

  if (!/^\/api\//.test(video.hlsMasterPlaylist)) {
    return res.redirect(302, video.hlsMasterPlaylist);
  }

  const filePath = resolveMediaPath(video._id, "master.m3u8");
  if (!(await fileExists(filePath))) {
    throw ApiError.notFound("Master playlist is unavailable", { code: "PLAYLIST_NOT_FOUND" });
  }

  res.setHeader("Content-Type", "application/vnd.apple.mpegurl");
  res.setHeader("Cache-Control", "public, max-age=30");
  res.setHeader("Access-Control-Allow-Origin", req.headers.origin || "*");
  return res.sendFile(path.resolve(filePath));
});

/**
 * Serves rendition playlists and media segments with correct MIME types.
 */
export const getMediaFile = asyncHandler(async (req, res) => {
  const video = await loadPlayableVideo(req.params.videoId, req);
  assertPlayable(video);

  const { quality, file } = req.params;
  if (!/^[A-Za-z0-9_-]+$/.test(quality) || !SAFE_SEGMENT.test(file)) {
    throw ApiError.badRequest("Invalid media file");
  }

  const knownQuality = (video.availableQualities || []).some(
    (entry) => entry.label === quality && Number(entry.height) <= MAX_STREAM_HEIGHT
  );
  if (!knownQuality) {
    // Fall back to the master playlist for renderers that request it through
    // this route (some players append master.m3u8 as the "quality").
    if (file === "master.m3u8" || quality === "master.m3u8") {
      return res.redirect(302, `/api/stream/${video._id}/master.m3u8`);
    }
    throw ApiError.notFound("Requested quality is not available for this video", {
      code: "QUALITY_NOT_FOUND",
    });
  }

  const relative = `${quality}/${file}`;
  const filePath = resolveMediaPath(video._id, relative);
  if (!(await fileExists(filePath))) {
    throw ApiError.notFound("Media file not found", { code: "MEDIA_NOT_FOUND" });
  }

  const contentType = mediaContentType(filePath);
  const isPlaylist = file.endsWith(".m3u8");

  res.setHeader("Content-Type", contentType);
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader(
    "Cache-Control",
    isPlaylist ? "public, max-age=30" : "public, max-age=31536000, immutable"
  );
  res.setHeader("Access-Control-Allow-Origin", req.headers.origin || "*");

  return res.sendFile(path.resolve(filePath), {
    headers: { "Content-Type": contentType },
  });
});

export const getSubtitle = asyncHandler(async (req, res) => {
  const video = await loadPlayableVideo(req.params.videoId, req);
  const { file } = req.params;

  if (!/^[A-Za-z0-9_-]+\.vtt$/.test(file)) {
    throw ApiError.badRequest("Invalid subtitle file");
  }

  if (isAzureEnabled() && !/^https?:\/\//.test(video.hlsMasterPlaylist)) {
    throw ApiError.notFound("Subtitle not found");
  }

  const filePath = resolveMediaPath(video._id, `subtitles/${file}`);
  if (!(await fileExists(filePath))) {
    throw ApiError.notFound("Subtitle not found", { code: "SUBTITLE_NOT_FOUND" });
  }

  res.setHeader("Content-Type", "text/vtt");
  res.setHeader("Cache-Control", "public, max-age=300");
  return res.sendFile(path.resolve(filePath));
});

/**
 * Authorised download of the original file (only when the video permits it).
 */
export const downloadVideo = asyncHandler(async (req, res) => {
  const video = await loadPlayableVideo(req.params.videoId, req);

  if (!video.downloadable) {
    throw ApiError.forbidden("This title is not available for download", {
      code: "DOWNLOAD_DISABLED",
    });
  }

  if (video.storageProvider === "azure" && video.videoUrl) {
    return res.redirect(302, video.videoUrl);
  }

  if (!video.originalFilePath) {
    throw ApiError.notFound("Download source is unavailable", { code: "DOWNLOAD_NOT_FOUND" });
  }

  const absolute = path.resolve(video.originalFilePath);
  const originalsRoot = path.resolve(env.uploadsRoot, "originals");
  if (!absolute.startsWith(originalsRoot)) {
    throw ApiError.forbidden("Download path rejected");
  }

  if (!(await fileExists(absolute))) {
    throw ApiError.notFound("Download source is unavailable", { code: "DOWNLOAD_NOT_FOUND" });
  }

  const safeTitle = video.title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
  res.download(absolute, `${safeTitle || "streamx-video"}${path.extname(absolute)}`);
});

export default {
  getStreamInfo,
  getMasterPlaylist,
  getMediaFile,
  getSubtitle,
  downloadVideo,
};
