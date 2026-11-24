import express from "express";
import { addToWatchlist, getWatchlist, removeFromWatchlist } from "../controllers/watchlist.controller.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

router.use(requireAuth);

router.get("/", getWatchlist);
router.post("/:videoId", addToWatchlist);
router.delete("/:videoId", removeFromWatchlist);

export default router;
