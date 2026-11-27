import bcrypt from "bcryptjs";
import { User } from "../models/User.js";

const BCRYPT_ROUNDS = Number(process.env.BCRYPT_ROUNDS || 10);

export const AVATAR_COLORS = [
  "#22d3ee",
  "#38bdf8",
  "#818cf8",
  "#c084fc",
  "#f472b6",
  "#fb7185",
  "#fbbf24",
  "#34d399",
];

export const DEFAULT_PROFILE_COLOR = "#22d3ee";

/**
 * Creates the default profile for an account that does not have one yet.
 * Existing v1.0 accounts keep every title they could already see because the
 * default limit is unrestricted.
 */
export async function ensureDefaultProfile(user) {
  if (!user) return user;
  if (Array.isArray(user.profiles) && user.profiles.length > 0) return user;

  user.profiles = [
    {
      name: "Primary",
      avatarColor: DEFAULT_PROFILE_COLOR,
      maturityLimit: "all",
      hasPin: false,
    },
  ];
  await user.save();
  return user;
}

/** The client-safe representation of a profile (never exposes the PIN hash). */
export function publicProfile(profile) {
  if (!profile) return null;
  const value = typeof profile.toObject === "function" ? profile.toObject() : profile;
  return {
    id: String(value._id),
    name: value.name,
    avatarColor: value.avatarColor || DEFAULT_PROFILE_COLOR,
    avatarUrl: value.avatarUrl || "",
    isKids: Boolean(value.isKids),
    maturityLimit: value.maturityLimit || "all",
    hasPin: Boolean(value.hasPin),
    language: value.language || "en",
    autoplayNext: value.autoplayNext !== false,
    preferredQuality: value.preferredQuality || "auto",
    createdAt: value.createdAt,
  };
}

export function publicProfiles(user) {
  return (user?.profiles || []).map(publicProfile);
}

/**
 * Resolves the profile a request is acting as.
 *
 * The active profile travels in the `x-streamx-profile` header. When the header
 * is missing or unknown the first profile is used, so every existing request
 * keeps working unchanged.
 */
export function resolveProfile(user, profileId) {
  const profiles = user?.profiles || [];
  if (profiles.length === 0) return null;

  if (profileId) {
    const match = profiles.find((profile) => String(profile._id) === String(profileId));
    if (match) return match;
  }
  return profiles[0];
}

/** Hashes a new PIN. Returns null when the PIN should be removed. */
export async function hashPin(pin) {
  if (pin === null || pin === undefined || pin === "") return "";
  return bcrypt.hash(String(pin), BCRYPT_ROUNDS);
}

export async function verifyPin(profile, pin) {
  if (!profile?.hasPin) return true;
  if (!profile.pinHash) return false;
  return bcrypt.compare(String(pin || ""), profile.pinHash);
}

export { User };
export default {
  AVATAR_COLORS,
  DEFAULT_PROFILE_COLOR,
  ensureDefaultProfile,
  publicProfile,
  publicProfiles,
  resolveProfile,
  hashPin,
  verifyPin,
};
