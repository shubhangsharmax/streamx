import { ApiError } from "../utils/ApiError.js";
import { verifyAccessToken } from "../utils/tokens.js";
import { User } from "../models/User.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { resolveProfile } from "../services/profile.service.js";

function extractToken(req) {
  const header = req.headers.authorization || "";
  if (header.startsWith("Bearer ")) {
    return header.slice(7).trim();
  }
  return null;
}

/**
 * Attaches the active profile to the request.
 *
 * The active profile is chosen with the `x-streamx-profile` header. When the
 * header is absent or unknown the first profile is used, which keeps the
 * parental controls permissive for any request that does not opt in.
 */
function attachProfile(req, user) {
  const requestedId = req.headers["x-streamx-profile"] || req.query?.profileId;
  req.profile = resolveProfile(user, requestedId);
  req.profileId = req.profile ? req.profile._id : null;
  req.maturityLimit = req.profile?.maturityLimit || "all";
  return req.profile;
}

/**
 * Resolves the current user when a valid access token is supplied.
 * Never throws; used for endpoints that enrich responses for signed-in users.
 */
export const optionalAuth = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req);
  if (!token) return next();

  try {
    const payload = verifyAccessToken(token);
    const user = await User.findById(payload.sub);
    if (user) {
      req.user = user;
      req.userId = user._id;
      attachProfile(req, user);
    }
  } catch {
    // Invalid/expired tokens are simply treated as anonymous for public routes.
  }
  return next();
});

/** Requires a valid access token and an existing user. */
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req);
  if (!token) {
    throw ApiError.unauthorized("Please sign in to continue", { code: "NO_TOKEN" });
  }

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (error) {
    const expired = error.name === "TokenExpiredError";
    throw ApiError.unauthorized(
      expired ? "Session expired. Please sign in again." : "Invalid authentication token",
      { code: expired ? "TOKEN_EXPIRED" : "INVALID_TOKEN" }
    );
  }

  if (payload.type !== "access") {
    throw ApiError.unauthorized("Invalid authentication token", { code: "INVALID_TOKEN" });
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    throw ApiError.unauthorized("Account no longer exists", { code: "USER_NOT_FOUND" });
  }

  req.user = user;
  req.userId = user._id;
  attachProfile(req, user);
  return next();
});

/** Requires authentication plus an administrator role. */
export const requireAdmin = [
  requireAuth,
  (req, _res, next) => {
    if (req.user?.role !== "admin") {
      return next(ApiError.forbidden("Administrator access is required", { code: "ADMIN_ONLY" }));
    }
    return next();
  },
];

export default { requireAuth, optionalAuth, requireAdmin, attachProfile };
