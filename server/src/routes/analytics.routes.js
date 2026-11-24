import express from "express";
import { trackEvent } from "../controllers/analytics.controller.js";
import { optionalAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { analyticsLimiter } from "../middleware/rateLimits.js";
import { analyticsEventSchema } from "../validators/schemas.js";

const router = express.Router();

router.post(
  "/events",
  analyticsLimiter,
  optionalAuth,
  validate({ body: analyticsEventSchema }),
  trackEvent
);

export default router;
