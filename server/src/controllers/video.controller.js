import { Video } from "../models/Video.js";
import { WatchHistory } from "../models/WatchHistory.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { buildPagination, escapeRegex } from "../utils/pagination.js";

const PUBLIC_FIELDS = "-originalFilePath -processingError";

function isAdmin(req) {
  return req.user?.role === "admin";
}

function publicFilter(req, extra = {}) {
  const includeUnpublished =
    req.query.includeUnpublished === "true" && isAdmin(req);
  return {
    ...(includeUnpublished ? {} : { published: true }),
    ...extra,
  };
}

function sortFor(sort) {
  switch (sort) {
    case "oldest":
      return { createdAt: 1 };
    case "title":
      return { title: 1 };
    case "rating":
      return { rating: -1, createdAt: -1 };
    case "year":
      return { releaseYear: -1 };
    case "views":
      return { views: -1, createdAt: -1 };
    case "trending":
      return { trendingScore: -1, views: -1, createdAt: -1 };
    case "newest":
    default:
      return { createdAt: -1 };
  }
}

function buildListFilter(req) {
  const { q, search, genre, type, year, featured } = req.validated?.query || req.query;
  const filter = publicFilter(req);
  const term = (search || q || "").trim();

  if (term) {
    const regex = new RegExp(escapeRegex(term), "i");
    filter.$or = [{ title: regex }, { description: regex }, { genre: regex }, { tags: regex }];
  }
  if (genre && genre.toLowerCase() !== "all") {
    filter.genre = new RegExp(`^${escapeRegex(genre)}$`, "i");
  }
  if (type) filter.contentType = type;
  if (year) filter.releaseYear = Number(year);
  if (featured === "true") filter.featured = true;
  if (featured === "false") filter.featured = false;

  return filter;
}

/**
 * Picks the titles that belong next to a given video.
 *
 * A pure genre match leaves most detail pages empty as soon as the catalogue
 * grows, so the ranking falls back to shared tags and the same content type.
 */
function scoreRelated(video, candidate) {
  let score = 0;
  if (candidate.genre && candidate.genre === video.genre) score += 10;

  const tags = new Set((video.tags || []).map((tag) => String(tag).toLowerCase()));
  const sharedTags = (candidate.tags || []).filter((tag) => tags.has(String(tag).toLowerCase())).length;
  score += sharedTags * 3;

  if (candidate.contentType && candidate.contentType === video.contentType) score += 2;
  if (candidate.featured) score += 1;
  if (candidate.rating) score += Math.min(2, candidate.rating / 5);

  return score;
}

async function findRelated(req, video, limit = 8) {
  const candidates = await Video.find(publicFilter(req, { _id: { $ne: video._id } }))
    .select(PUBLIC_FIELDS)
    .sort({ views: -1 })
    .limit(40)
    .lean();

  return candidates
    .map((candidate) => ({ candidate, score: scoreRelated(video, candidate) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || (b.candidate.views || 0) - (a.candidate.views || 0))
    .slice(0, limit)
    .map((entry) => entry.candidate);
}

export const getVideos = asyncHandler(async (req, res) => {
  const { page, limit } = req.validated.query;
  const filter = buildListFilter(req);

  const [videos, total] = await Promise.all([
    Video.find(filter)
      .select(PUBLIC_FIELDS)
      .sort(sortFor(req.validated.query.sort))
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Video.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    message: "Videos fetched successfully",
    count: videos.length,
    data: videos,
    pagination: buildPagination({ page, limit, total }),
  });
});

export const getFeaturedVideos = asyncHandler(async (req, res) => {
  const videos = await Video.find(publicFilter(req, { featured: true }))
    .select(PUBLIC_FIELDS)
    .sort({ createdAt: -1 })
    .limit(6)
    .lean();

  res.status(200).json({
    success: true,
    message: "Featured videos fetched successfully",
    count: videos.length,
    data: videos,
  });
});

export const getTrendingVideos = asyncHandler(async (req, res) => {
  const limit = Math.min(24, Math.max(1, Number(req.query.limit) || 10));
  const videos = await Video.find(publicFilter(req))
    .select(PUBLIC_FIELDS)
    .sort({ trendingScore: -1, views: -1, createdAt: -1 })
    .limit(limit)
    .lean();

  res.status(200).json({
    success: true,
    message: "Trending videos fetched successfully",
    count: videos.length,
    data: videos,
  });
});

export const getRecentlyAdded = asyncHandler(async (req, res) => {
  const limit = Math.min(24, Math.max(1, Number(req.query.limit) || 10));
  const videos = await Video.find(publicFilter(req))
    .select(PUBLIC_FIELDS)
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  res.status(200).json({
    success: true,
    message: "Recently added videos fetched successfully",
    count: videos.length,
    data: videos,
  });
});

export const searchVideos = asyncHandler(async (req, res) => {
  const term = String(req.query.q || req.query.search || "").trim();
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 24));

  if (!term) {
    return res.status(200).json({
      success: true,
      message: "Search results",
      count: 0,
      data: [],
      pagination: buildPagination({ page, limit, total: 0 }),
    });
  }

  const regex = new RegExp(escapeRegex(term), "i");
  const filter = publicFilter(req, {
    $or: [{ title: regex }, { description: regex }, { genre: regex }, { tags: regex }],
  });

  const [videos, total] = await Promise.all([
    Video.find(filter)
      .select(PUBLIC_FIELDS)
      .sort({ trendingScore: -1, releaseYear: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Video.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    message: `Search results for "${term}"`,
    count: videos.length,
    data: videos,
    pagination: buildPagination({ page, limit, total }),
  });
});

export const getVideosByGenre = asyncHandler(async (req, res) => {
  const genre = req.params.genre;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 24));

  const filter = publicFilter(req, { genre: new RegExp(`^${escapeRegex(genre)}$`, "i") });

  const [videos, total] = await Promise.all([
    Video.find(filter)
      .select(PUBLIC_FIELDS)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Video.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    message: `Videos in ${genre}`,
    count: videos.length,
    data: videos,
    pagination: buildPagination({ page, limit, total }),
  });
});

export const getGenres = asyncHandler(async (req, res) => {
  // Optional content-type filter keeps the chip counts in sync with the
  // catalogue the visitor is currently browsing (movies vs. series).
  const type = req.query.type === "movie" || req.query.type === "series" ? req.query.type : null;

  const genres = await Video.aggregate([
    { $match: publicFilter(req, type ? { contentType: type } : {}) },
    { $group: { _id: "$genre", count: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);

  res.status(200).json({
    success: true,
    message: "Genres fetched successfully",
    count: genres.length,
    data: genres.map((item) => ({ genre: item._id, count: item.count })),
  });
});

export const getVideoById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const isObjectId = /^[a-fA-F0-9]{24}$/.test(id);

  const filter = isObjectId ? { _id: id } : { slug: id.toLowerCase() };
  if (!isAdmin(req)) filter.published = true;

  const video = await Video.findOne(filter).select(PUBLIC_FIELDS).lean();

  if (!video) {
    throw ApiError.notFound("Video not found", { code: "VIDEO_NOT_FOUND" });
  }

  const related = await findRelated(req, video, 8);

  let resume = null;
  if (req.userId) {
    const history = await WatchHistory.findOne({ userId: req.userId, videoId: video._id }).lean();
    if (history && !history.completed && history.progress > 5) {
      resume = { position: history.progress, duration: history.duration };
    }
  }

  // Count a view for public detail visits without blocking the response.
  if (!isAdmin(req)) {
    Video.updateOne({ _id: video._id }, { $inc: { views: 1 } }).catch(() => {});
  }

  res.status(200).json({
    success: true,
    message: "Video fetched successfully",
    data: { video, related, resume },
  });
});

export const getRelatedVideos = asyncHandler(async (req, res) => {
  const video = await Video.findById(req.params.id).select("genre tags contentType");
  if (!video) throw ApiError.notFound("Video not found");

  const related = await findRelated(req, video, 8);

  res.status(200).json({
    success: true,
    message: "Related videos fetched successfully",
    count: related.length,
    data: related,
  });
});

export default {
  getVideos,
  getFeaturedVideos,
  getTrendingVideos,
  getRecentlyAdded,
  searchVideos,
  getVideosByGenre,
  getGenres,
  getVideoById,
  getRelatedVideos,
};
