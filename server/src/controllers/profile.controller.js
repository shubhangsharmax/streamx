import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { isLooserLimit } from "../utils/maturity.js";
import {
  AVATAR_COLORS,
  DEFAULT_PROFILE_COLOR,
  hashPin,
  publicProfile,
  publicProfiles,
  verifyPin,
} from "../services/profile.service.js";

const MAX_PROFILES = 5;

function findProfile(user, profileId) {
  const profile = (user.profiles || []).find(
    (entry) => String(entry._id) === String(profileId)
  );
  if (!profile) {
    throw ApiError.notFound("Profile not found", { code: "PROFILE_NOT_FOUND" });
  }
  return profile;
}

/**
 * Loads the account with the PIN hashes selected so a PIN can be verified.
 */
async function loadUserWithPins(userId) {
  const user = await User.findById(userId).select("+profiles.pinHash");
  if (!user) throw ApiError.notFound("Account not found", { code: "USER_NOT_FOUND" });
  return user;
}

export const listProfiles = asyncHandler(async (req, res) => {
  const user = await loadUserWithPins(req.userId);
  res.status(200).json({
    success: true,
    message: "Profiles fetched successfully",
    count: user.profiles.length,
    data: publicProfiles(user),
    meta: { maxProfiles: MAX_PROFILES, avatarColors: AVATAR_COLORS },
  });
});

export const createProfile = asyncHandler(async (req, res) => {
  const payload = req.validated.body;
  const user = await loadUserWithPins(req.userId);

  if (user.profiles.length >= MAX_PROFILES) {
    throw ApiError.conflict(`You can keep up to ${MAX_PROFILES} profiles`, {
      code: "PROFILE_LIMIT_REACHED",
    });
  }

  const profile = {
    name: payload.name,
    avatarColor: payload.avatarColor || DEFAULT_PROFILE_COLOR,
    avatarUrl: payload.avatarUrl || "",
    isKids: Boolean(payload.isKids),
    maturityLimit: payload.maturityLimit || (payload.isKids ? "PG" : "all"),
    language: payload.language || "en",
    autoplayNext: payload.autoplayNext !== false,
    preferredQuality: payload.preferredQuality || "auto",
    hasPin: Boolean(payload.pin),
  };
  if (payload.pin) profile.pinHash = await hashPin(payload.pin);

  user.profiles.push(profile);
  await user.save();

  const created = user.profiles[user.profiles.length - 1];
  res.status(201).json({
    success: true,
    message: "Profile created",
    data: publicProfile(created),
  });
});

export const updateProfileSettings = asyncHandler(async (req, res) => {
  const payload = req.validated.body;
  const user = await loadUserWithPins(req.userId);
  const profile = findProfile(user, req.params.profileId);

  // A protected profile needs its PIN before the restrictions can be relaxed.
  const loosens =
    (payload.maturityLimit !== undefined &&
      isLooserLimit(profile.maturityLimit, payload.maturityLimit)) ||
    (payload.isKids === false && profile.isKids === true);

  if (profile.hasPin && (loosens || payload.pin !== undefined)) {
    const ok = await verifyPin(profile, payload.currentPin);
    if (!ok) {
      throw ApiError.forbidden("That PIN is not correct", { code: "INVALID_PIN" });
    }
  }

  if (payload.name !== undefined) profile.name = payload.name;
  if (payload.avatarColor !== undefined) profile.avatarColor = payload.avatarColor;
  if (payload.avatarUrl !== undefined) profile.avatarUrl = payload.avatarUrl;
  if (payload.language !== undefined) profile.language = payload.language;
  if (payload.autoplayNext !== undefined) profile.autoplayNext = payload.autoplayNext;
  if (payload.preferredQuality !== undefined) profile.preferredQuality = payload.preferredQuality;

  if (payload.isKids !== undefined) {
    profile.isKids = payload.isKids;
    // A kids profile always carries a restrictive limit.
    if (payload.isKids && !payload.maturityLimit) {
      profile.maturityLimit = "PG";
    }
  }
  if (payload.maturityLimit !== undefined) profile.maturityLimit = payload.maturityLimit;

  if (payload.pin !== undefined) {
    if (payload.pin === null) {
      profile.pinHash = "";
      profile.hasPin = false;
    } else {
      profile.pinHash = await hashPin(payload.pin);
      profile.hasPin = true;
    }
  }

  await user.save();

  res.status(200).json({
    success: true,
    message: "Profile updated",
    data: publicProfile(profile),
  });
});

export const deleteProfile = asyncHandler(async (req, res) => {
  const user = await loadUserWithPins(req.userId);
  const profile = findProfile(user, req.params.profileId);

  if (user.profiles.length <= 1) {
    throw ApiError.badRequest("The last profile cannot be deleted", {
      code: "LAST_PROFILE",
    });
  }

  // Deleting a protected profile requires its PIN.
  if (profile.hasPin) {
    const ok = await verifyPin(profile, req.body?.currentPin);
    if (!ok) {
      throw ApiError.forbidden("That PIN is not correct", { code: "INVALID_PIN" });
    }
  }

  user.profiles = user.profiles.filter(
    (entry) => String(entry._id) !== String(profile._id)
  );
  await user.save();

  res.status(200).json({
    success: true,
    message: "Profile deleted",
    data: { id: String(profile._id), profiles: publicProfiles(user) },
  });
});

/**
 * Verifies the PIN of a profile. Used when switching to a protected profile.
 */
export const verifyProfilePin = asyncHandler(async (req, res) => {
  const user = await loadUserWithPins(req.userId);
  const profile = findProfile(user, req.params.profileId);

  if (!profile.hasPin) {
    return res.status(200).json({
      success: true,
      message: "This profile does not need a PIN",
      data: { verified: true, profile: publicProfile(profile) },
    });
  }

  const ok = await verifyPin(profile, req.validated.body.pin);
  if (!ok) {
    throw ApiError.forbidden("That PIN is not correct", { code: "INVALID_PIN" });
  }

  res.status(200).json({
    success: true,
    message: "PIN verified",
    data: { verified: true, profile: publicProfile(profile) },
  });
});

export default {
  listProfiles,
  createProfile,
  updateProfileSettings,
  deleteProfile,
  verifyProfilePin,
};
