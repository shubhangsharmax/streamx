import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { publicProfiles } from "./profile.service.js";
import {
  hashToken,
  refreshCookieOptions,
  REFRESH_COOKIE,
  signAccessToken,
  signRefreshToken,
} from "../utils/tokens.js";

const BCRYPT_ROUNDS = Number(process.env.BCRYPT_ROUNDS || 10);

export async function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function comparePassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}

/**
 * Issues an access token plus a rotating refresh token stored as a hash.
 * The raw refresh token only ever leaves the server in an httpOnly cookie.
 */
export async function issueSession(user, req, res) {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  const refreshExpiresAt = new Date(
    Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000
  );

  await User.updateOne(
    { _id: user._id },
    {
      $push: {
        refreshTokens: {
          hash: hashToken(refreshToken),
          expiresAt: refreshExpiresAt,
          createdAt: new Date(),
          userAgent: String(req.headers["user-agent"] || "").slice(0, 300),
        },
      },
      $set: { lastLoginAt: new Date() },
    }
  );

  // Keep the session list small and free of expired entries.
  await User.updateOne(
    { _id: user._id },
    { $pull: { refreshTokens: { expiresAt: { $lt: new Date() } } } }
  );

  res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions());

  return { accessToken, refreshToken, refreshExpiresAt };
}

export function clearSessionCookie(res) {
  res.clearCookie(REFRESH_COOKIE, {
    ...refreshCookieOptions(),
    maxAge: undefined,
  });
}

export async function revokeRefreshToken(refreshToken) {
  if (!refreshToken) return;
  try {
    const payload = jwt.decode(refreshToken);
    if (!payload?.sub) return;
    await User.updateOne(
      { _id: payload.sub },
      { $pull: { refreshTokens: { hash: hashToken(refreshToken) } } }
    );
  } catch {
    // Ignore malformed tokens during logout.
  }
}

export function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    isEmailVerified: user.isEmailVerified,
    profileImage: user.profileImage || "",
    watchlist: (user.watchlist || []).map(String),
    profiles: publicProfiles(user),
    createdAt: user.createdAt,
  };
}

export default {
  hashPassword,
  comparePassword,
  issueSession,
  clearSessionCookie,
  revokeRefreshToken,
  publicUser,
};
