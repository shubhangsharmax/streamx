import express from "express";
import {
  createProfile,
  deleteProfile,
  listProfiles,
  updateProfileSettings,
  verifyProfilePin,
} from "../controllers/profile.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { pinLimiter } from "../middleware/rateLimits.js";
import {
  profileCreateSchema,
  profileIdParamSchema,
  profilePinSchema,
  profileUpdateSchema,
} from "../validators/schemas.js";

const router = express.Router();

router.use(requireAuth);

router.get("/", listProfiles);
router.post("/", validate({ body: profileCreateSchema }), createProfile);
router.patch(
  "/:profileId",
  validate({ params: profileIdParamSchema, body: profileUpdateSchema }),
  updateProfileSettings
);
router.delete("/:profileId", validate({ params: profileIdParamSchema }), deleteProfile);
router.post(
  "/:profileId/pin",
  pinLimiter,
  validate({ params: profileIdParamSchema, body: profilePinSchema }),
  verifyProfilePin
);

export default router;
