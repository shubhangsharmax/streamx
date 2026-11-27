import express from "express";
import {
  createVideo,
  deleteVideo,
  getDashboard,
  getVideoAdmin,
  listUsers,
  listVideos,
  publishVideo,
  retranscodeVideo,
  updateUser,
  updateVideo,
  uploadDiagnostics,
} from "../controllers/admin.controller.js";
import { getAnalytics } from "../controllers/analytics.controller.js";
import { requireAdmin } from "../middleware/auth.js";
import { handleVideoUpload } from "../middleware/upload.js";

const router = express.Router();

router.use(requireAdmin);

router.get("/dashboard", getDashboard);
router.get("/analytics", getAnalytics);
router.get("/diagnostics", uploadDiagnostics);

router.get("/videos", listVideos);
router.post("/videos", handleVideoUpload, createVideo);
router.get("/videos/:id", getVideoAdmin);
router.put("/videos/:id", updateVideo);
router.delete("/videos/:id", deleteVideo);
router.post("/videos/:id/publish", publishVideo);
router.post("/videos/:id/retranscode", retranscodeVideo);

router.get("/users", listUsers);
router.patch("/users/:id", updateUser);

export default router;
