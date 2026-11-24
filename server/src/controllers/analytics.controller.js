import { Video } from "../models/Video.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getQoeMetrics, recordEvent } from "../services/analytics.service.js";

export const trackEvent = asyncHandler(async (req, res) => {
  const payload = req.validated.body;

  const exists = await Video.exists({ _id: payload.videoId });
  if (!exists) throw ApiError.notFound("Video not found", { code: "VIDEO_NOT_FOUND" });

  await recordEvent({ ...payload, userId: req.userId });

  res.status(202).json({ success: true, message: "Event recorded" });
});

export const getAnalytics = asyncHandler(async (req, res) => {
  const days = Math.max(1, Math.min(90, Number(req.query.days) || 30));
  const metrics = await getQoeMetrics({ days });

  res.status(200).json({
    success: true,
    message: "QoE analytics fetched successfully",
    data: metrics,
  });
});

export default { trackEvent, getAnalytics };
