import express from "express";
import {
  clearHistory,
  deleteHistoryEntry,
  getHistory,
  getHistoryForVideo,
  upsertHistory,
} from "../controllers/history.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { historyUpsertSchema } from "../validators/schemas.js";

const router = express.Router();

router.use(requireAuth);

router.get("/", getHistory);
router.post("/", validate({ body: historyUpsertSchema }), upsertHistory);
router.delete("/", clearHistory);
router.get("/:videoId", getHistoryForVideo);
router.delete("/:videoId", deleteHistoryEntry);

export default router;
