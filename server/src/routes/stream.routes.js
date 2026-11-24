import express from "express";
import {
  downloadVideo,
  getMasterPlaylist,
  getMediaFile,
  getStreamInfo,
  getSubtitle,
} from "../controllers/stream.controller.js";
import { optionalAuth, requireAuth } from "../middleware/auth.js";

const router = express.Router();

router.get("/:videoId", optionalAuth, getStreamInfo);
router.get("/:videoId/master.m3u8", optionalAuth, getMasterPlaylist);
router.get("/:videoId/subtitles/:file", optionalAuth, getSubtitle);
router.get("/:videoId/download", requireAuth, downloadVideo);
router.get("/:videoId/:quality/:file", optionalAuth, getMediaFile);

export default router;
