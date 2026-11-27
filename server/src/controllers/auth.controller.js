import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { hashToken, REFRESH_COOKIE, verifyRefreshToken } from "../utils/tokens.js";
import {
  clearSessionCookie,
  comparePassword,
  hashPassword,
  issueSession,
  publicUser,
  revokeRefreshToken,
} from "../services/auth.service.js";
import { assertValidOtp, consumeOtp, requestOtp } from "../services/otp.service.js";
import { ensureDefaultProfile } from "../services/profile.service.js";

const RESET_TOKEN_TTL = "10m";

function resetTokenFor(email) {
  return jwt.sign({ email, purpose: "password_reset" }, env.jwtAccessSecret, {
    expiresIn: RESET_TOKEN_TTL,
    issuer: "streamx",
  });
}

function verifyResetToken(token) {
  try {
    const payload = jwt.verify(token, env.jwtAccessSecret, { issuer: "streamx" });
    if (payload.purpose !== "password_reset") throw new Error("wrong purpose");
    return payload;
  } catch {
    throw ApiError.badRequest("That reset link is invalid or has expired", {
      code: "RESET_TOKEN_INVALID",
    });
  }
}

function otpResponseMessage(purpose, delivery) {
  if (purpose === "password_reset") {
    return "If an account exists for that email, a reset code has been sent.";
  }
  if (delivery.provider === "azure" && delivery.delivered) {
    return "Verification code sent. Check your inbox.";
  }
  return (
    "Verification code generated. Email delivery is not configured in this environment, " +
    "so the code was logged to the server console (server/tmp/dev-emails.log)."
  );
}

export const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.validated.body;

  const existing = await User.findOne({ email }).select("+passwordHash");
  let user = existing;

  if (existing) {
    if (existing.isEmailVerified) {
      throw ApiError.conflict("An account with that email already exists", {
        code: "EMAIL_IN_USE",
      });
    }
    // Allow an unfinished registration to be completed again.
    existing.name = name;
    existing.passwordHash = await hashPassword(password);
    await existing.save();
  } else {
    user = await User.create({
      name,
      email,
      passwordHash: await hashPassword(password),
      isEmailVerified: false,
    });
    await ensureDefaultProfile(user);
  }

  let delivery;
  try {
    delivery = await requestOtp({ email, name, purpose: "verify_email" });
  } catch (error) {
    // The account exists; surface cooldown rate limits but don't leak internals.
    if (error.code === "OTP_COOLDOWN") throw error;
    throw new ApiError(
      502,
      "Account created but the verification email could not be sent. Try resending the code.",
      { code: "OTP_DELIVERY_FAILED" }
    );
  }

  res.status(201).json({
    success: true,
    message:
      delivery.provider === "azure" && delivery.delivered
        ? "Account created. Check your email for the verification code."
        : "Account created. Email delivery is not configured; the code was logged on the server.",
    data: {
      email: user.email,
      otpRequired: true,
      emailDelivery: {
        provider: delivery.provider,
        delivered: delivery.delivered,
        expiresInSeconds: delivery.expiresInSeconds,
        cooldownSeconds: delivery.cooldownSeconds,
        ...(delivery.devOtp ? { devOtp: delivery.devOtp } : {}),
      },
    },
  });
});

export const sendOtp = asyncHandler(async (req, res) => {
  const { email, purpose } = req.validated.body;

  const user = await User.findOne({ email });

  if (purpose === "verify_email") {
    if (!user) {
      throw ApiError.notFound("No account found for that email", { code: "USER_NOT_FOUND" });
    }
    if (user.isEmailVerified) {
      throw ApiError.badRequest("That email is already verified", { code: "ALREADY_VERIFIED" });
    }
  }

  // Password reset never reveals whether an account exists.
  if (purpose === "password_reset" && !user) {
    return res.status(200).json({
      success: true,
      message: otpResponseMessage(purpose, { provider: "console", delivered: false }),
      data: { email, purpose, cooldownSeconds: 60 },
    });
  }

  let delivery;
  try {
    delivery = await requestOtp({
      email,
      name: user?.name,
      purpose,
    });
  } catch (error) {
    if (error.code === "OTP_COOLDOWN") throw error;
    throw new ApiError(502, "The verification email could not be sent. Please try again.", {
      code: "OTP_DELIVERY_FAILED",
    });
  }

  res.status(200).json({
    success: true,
    message: otpResponseMessage(purpose, delivery),
    data: {
      email,
      purpose,
      emailDelivery: {
        provider: delivery.provider,
        delivered: delivery.delivered,
        expiresInSeconds: delivery.expiresInSeconds,
        cooldownSeconds: delivery.cooldownSeconds,
        ...(delivery.devOtp ? { devOtp: delivery.devOtp } : {}),
      },
    },
  });
});

export const verifyOtp = asyncHandler(async (req, res) => {
  const { email, otp, purpose } = req.validated.body;

  const record = await assertValidOtp({ email, otp, purpose });
  await consumeOtp(record);

  const user = await User.findOne({ email });
  if (!user) {
    throw ApiError.notFound("Account not found", { code: "USER_NOT_FOUND" });
  }

  if (purpose === "password_reset") {
    return res.status(200).json({
      success: true,
      message: "Code verified. Choose a new password.",
      data: { resetToken: resetTokenFor(user.email) },
    });
  }

  if (!user.isEmailVerified) {
    user.isEmailVerified = true;
    await user.save();
  }

  const session = await issueSession(user, req, res);

  return res.status(200).json({
    success: true,
    message: "Email verified. Welcome to StreamX.",
    data: {
      user: publicUser(user),
      accessToken: session.accessToken,
    },
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.validated.body;

  const user = await User.findOne({ email }).select("+passwordHash");
  if (!user) {
    throw ApiError.unauthorized("Incorrect email or password", { code: "INVALID_CREDENTIALS" });
  }

  const valid = await comparePassword(password, user.passwordHash);
  if (!valid) {
    throw ApiError.unauthorized("Incorrect email or password", { code: "INVALID_CREDENTIALS" });
  }

  if (!user.isEmailVerified) {
    throw new ApiError(403, "Verify your email before signing in", {
      code: "EMAIL_NOT_VERIFIED",
      details: [{ field: "email", message: "Email verification required" }],
    });
  }

  const session = await issueSession(user, req, res);

  res.status(200).json({
    success: true,
    message: "Signed in successfully",
    data: {
      user: publicUser(await ensureDefaultProfile(user)),
      accessToken: session.accessToken,
    },
  });
});

export const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token) {
    throw ApiError.unauthorized("No refresh token", { code: "NO_REFRESH_TOKEN" });
  }

  let payload;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    clearSessionCookie(res);
    throw ApiError.unauthorized("Session expired. Please sign in again.", {
      code: "REFRESH_EXPIRED",
    });
  }

  const user = await User.findById(payload.sub).select("+refreshTokens");
  if (!user) {
    clearSessionCookie(res);
    throw ApiError.unauthorized("Account not found", { code: "USER_NOT_FOUND" });
  }

  user.pruneRefreshTokens();
  const tokenHash = hashToken(token);
  const stored = user.refreshTokens.find((entry) => entry.hash === tokenHash);
  if (!stored) {
    // Token reuse or revocation: clear all sessions for safety.
    await User.updateOne({ _id: user._id }, { $set: { refreshTokens: [] } });
    clearSessionCookie(res);
    throw ApiError.unauthorized("Session is no longer valid", { code: "REFRESH_REVOKED" });
  }

  // Rotate: remove the used token, issue a new access + refresh pair.
  user.refreshTokens = user.refreshTokens.filter((entry) => entry.hash !== tokenHash);
  await user.save();

  const session = await issueSession(user, req, res);

  res.status(200).json({
    success: true,
    message: "Session refreshed",
    data: {
      user: publicUser(await ensureDefaultProfile(user)),
      accessToken: session.accessToken,
    },
  });
});

export const logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE];
  await revokeRefreshToken(token);
  clearSessionCookie(res);
  res.status(200).json({ success: true, message: "Signed out successfully" });
});

export const me = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId).populate({
    path: "watchlist",
    select: "title slug thumbnailUrl posterUrl releaseYear genre duration rating contentType",
  });

  await ensureDefaultProfile(user);

  res.status(200).json({
    success: true,
    message: "Profile retrieved",
    data: {
      user: publicUser(user),
      watchlist: user.watchlist,
    },
  });
});

/**
 * Lists the active refresh sessions for the account so a user can spot (and
 * revoke) devices they do not recognise.
 */
export const listSessions = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId).select("+refreshTokens");
  if (!user) throw ApiError.notFound("Account not found", { code: "USER_NOT_FOUND" });

  user.pruneRefreshTokens();
  const currentHash = req.cookies?.[REFRESH_COOKIE] ? hashToken(req.cookies[REFRESH_COOKIE]) : "";

  const sessions = (user.refreshTokens || []).map((entry) => ({
    id: entry.hash.slice(0, 12),
    createdAt: entry.createdAt,
    expiresAt: entry.expiresAt,
    userAgent: entry.userAgent || "Unknown device",
    current: entry.hash === currentHash,
  }));

  res.status(200).json({
    success: true,
    message: "Sessions fetched successfully",
    count: sessions.length,
    data: sessions,
  });
});

/**
 * Signs out every other device, keeping the session that made the request.
 */
export const revokeOtherSessions = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token) {
    throw ApiError.unauthorized("No refresh token", { code: "NO_REFRESH_TOKEN" });
  }

  const currentHash = hashToken(token);
  const user = await User.findById(req.userId).select("+refreshTokens");
  if (!user) throw ApiError.notFound("Account not found", { code: "USER_NOT_FOUND" });

  const before = (user.refreshTokens || []).length;
  user.refreshTokens = (user.refreshTokens || []).filter((entry) => entry.hash === currentHash);
  await user.save();

  res.status(200).json({
    success: true,
    message: "Other sessions signed out",
    data: { revoked: Math.max(0, before - user.refreshTokens.length) },
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const { name, profileImage } = req.body || {};
  const updates = {};

  if (typeof name === "string") {
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 80) {
      throw ApiError.badRequest("Name must be between 2 and 80 characters");
    }
    updates.name = trimmed;
  }

  if (typeof profileImage === "string") {
    if (profileImage && !/^https?:\/\//i.test(profileImage)) {
      throw ApiError.badRequest("Profile image must be a valid URL");
    }
    updates.profileImage = profileImage.slice(0, 500);
  }

  const user = await User.findByIdAndUpdate(req.userId, updates, {
    returnDocument: "after",
    runValidators: true,
  });

  res.status(200).json({
    success: true,
    message: "Profile updated",
    data: { user: publicUser(user) },
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.validated.body;
  const user = await User.findOne({ email });

  if (user) {
    try {
      await requestOtp({ email, name: user.name, purpose: "password_reset" });
    } catch (error) {
      if (error.code !== "OTP_COOLDOWN") {
        throw new ApiError(502, "The reset email could not be sent. Please try again.", {
          code: "OTP_DELIVERY_FAILED",
        });
      }
    }
  }

  // Always the same response so the endpoint cannot be used to enumerate accounts.
  res.status(200).json({
    success: true,
    message: "If an account exists for that email, a reset code has been sent.",
    data: { email, purpose: "password_reset", cooldownSeconds: 60 },
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { email, otp, resetToken, password } = req.validated.body;

  let emailForReset = email;
  if (resetToken) {
    const payload = verifyResetToken(resetToken);
    emailForReset = payload.email;
  } else {
    const record = await assertValidOtp({ email, otp, purpose: "password_reset" });
    await consumeOtp(record);
  }

  const user = await User.findOne({ email: emailForReset });
  if (!user) {
    throw ApiError.badRequest("Unable to reset that account", { code: "RESET_FAILED" });
  }

  user.passwordHash = await hashPassword(password);
  user.refreshTokens = [];
  if (!user.isEmailVerified) user.isEmailVerified = true;
  await user.save();

  clearSessionCookie(res);

  res.status(200).json({
    success: true,
    message: "Password updated. Sign in with your new password.",
  });
});

export default {
  register,
  sendOtp,
  verifyOtp,
  login,
  refresh,
  logout,
  me,
  updateProfile,
  forgotPassword,
  resetPassword,
};
