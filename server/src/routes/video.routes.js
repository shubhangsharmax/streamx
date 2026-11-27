import express from "express";
import {
  getVideos,
  getFeaturedVideos,
  getTrendingVideos,
  getRecentlyAdded,
  getRecommendedVideos,
  searchVideos,
  getVideosByGenre,
  getGenres,
  getVideoById,
  getRelatedVideos,
} from "../controllers/video.controller.js";
import { optionalAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { videoListQuerySchema } from "../validators/schemas.js";

const router = express.Router();

router.use(optionalAuth);

// Literal routes must be registered before the generic /:id route.
router.get("/", validate({ query: videoListQuerySchema }), getVideos);
router.get("/genres", getGenres);
router.get("/featured", getFeaturedVideos);
router.get("/trending", getTrendingVideos);
router.get("/recent", getRecentlyAdded);
router.get("/recommended", getRecommendedVideos);
router.get("/search", searchVideos);
router.get("/genre/:genre", getVideosByGenre);
router.get("/:id/related", getRelatedVideos);
router.get("/:id", getVideoById);

export default router;
