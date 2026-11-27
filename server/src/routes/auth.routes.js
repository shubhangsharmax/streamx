import express from "express";
import {
  forgotPassword,
  listSessions,
  login,
  logout,
  me,
  refresh,
  register,
  resetPassword,
  revokeOtherSessions,
  sendOtp,
  updateProfile,
  verifyOtp,
} from "../controllers/auth.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { authLimiter, loginLimiter, otpLimiter } from "../middleware/rateLimits.js";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  sendOtpSchema,
  verifyOtpSchema,
} from "../validators/schemas.js";

const router = express.Router();

router.post("/register", authLimiter, validate({ body: registerSchema }), register);
router.post("/login", loginLimiter, validate({ body: loginSchema }), login);
router.post("/send-otp", otpLimiter, validate({ body: sendOtpSchema }), sendOtp);
router.post("/verify-otp", authLimiter, validate({ body: verifyOtpSchema }), verifyOtp);
router.post("/refresh", refresh);
router.post("/logout", logout);
router.post("/forgot-password", otpLimiter, validate({ body: forgotPasswordSchema }), forgotPassword);
router.post("/reset-password", authLimiter, validate({ body: resetPasswordSchema }), resetPassword);
router.get("/me", requireAuth, me);
router.patch("/me", requireAuth, updateProfile);
router.get("/sessions", requireAuth, listSessions);
router.post("/sessions/revoke-others", requireAuth, revokeOtherSessions);

export default router;
