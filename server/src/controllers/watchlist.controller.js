import { User } from "../models/User.js";
import { Video } from "../models/Video.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { buildPagination } from "../utils/pagination.js";

const POPULATE =
  "title slug thumbnailUrl posterUrl backdropUrl releaseYear genre duration rating contentType hlsMasterPlaylist";

export const getWatchlist = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 24));

  const user = await User.findById(req.userId).populate({
    path: "watchlist",
    select: POPULATE,
    options: { sort: { createdAt: -1 } },
  });

  const items = (user?.watchlist || []).filter(Boolean);
  const paged = items.slice((page - 1) * limit, page * limit);

  res.status(200).json({
    success: true,
    message: "Watchlist fetched successfully",
    count: paged.length,
    data: paged,
    pagination: buildPagination({ page, limit, total: items.length }),
  });
});

export const addToWatchlist = asyncHandler(async (req, res) => {
  const { videoId } = req.params;

  const video = await Video.findOne({ _id: videoId, published: true }).select("_id");
  if (!video) throw ApiError.notFound("Video not found", { code: "VIDEO_NOT_FOUND" });

  await User.updateOne({ _id: req.userId }, { $addToSet: { watchlist: video._id } });

  const user = await User.findById(req.userId).select("watchlist");
  res.status(200).json({
    success: true,
    message: "Added to My List",
    data: { videoId, watchlist: (user.watchlist || []).map(String) },
  });
});

export const removeFromWatchlist = asyncHandler(async (req, res) => {
  const { videoId } = req.params;

  await User.updateOne({ _id: req.userId }, { $pull: { watchlist: videoId } });

  const user = await User.findById(req.userId).select("watchlist");
  res.status(200).json({
    success: true,
    message: "Removed from My List",
    data: { videoId, watchlist: (user.watchlist || []).map(String) },
  });
});

export default { getWatchlist, addToWatchlist, removeFromWatchlist };
