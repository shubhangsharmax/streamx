import mongoose from "mongoose";
import { MATURITY_LIMITS } from "../utils/maturity.js";

export const MAX_PROFILES = 5;

const profileSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Profile name is required"],
      trim: true,
      minlength: [1, "Profile name is required"],
      maxlength: [40, "Profile name is too long"],
    },
    // A colour keeps the avatar original and avoids storing third-party images.
    avatarColor: {
      type: String,
      default: "#22d3ee",
      match: [/^#[0-9a-fA-F]{6}$/, "Avatar colour must be a hex value"],
    },
    avatarUrl: { type: String, default: "" },
    isKids: { type: Boolean, default: false },
    maturityLimit: {
      type: String,
      enum: MATURITY_LIMITS,
      default: "all",
    },
    // The PIN hash is never selected by default; `hasPin` carries the flag.
    pinHash: { type: String, default: "", select: false },
    hasPin: { type: Boolean, default: false },
    language: { type: String, default: "en", maxlength: 12 },
    autoplayNext: { type: Boolean, default: true },
    preferredQuality: {
      type: String,
      enum: ["auto", "360p", "480p", "720p"],
      default: "auto",
    },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const refreshTokenSchema = new mongoose.Schema(
  {
    hash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, default: Date.now },
    userAgent: { type: String, maxlength: 300 },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: [2, "Name must be at least 2 characters"],
      maxlength: [80, "Name must be at most 80 characters"],
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please provide a valid email address"],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
      index: true,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    profileImage: {
      type: String,
      default: "",
    },
    watchlist: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Video",
      },
    ],
    profiles: {
      type: [profileSchema],
      default: [],
      validate: {
        validator: (value) => value.length <= MAX_PROFILES,
        message: `A maximum of ${MAX_PROFILES} profiles is allowed`,
      },
    },
    refreshTokens: {
      type: [refreshTokenSchema],
      select: false,
      default: [],
    },
    lastLoginAt: Date,
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        delete ret.passwordHash;
        delete ret.refreshTokens;
        delete ret.__v;
        if (Array.isArray(ret.profiles)) {
          ret.profiles = ret.profiles.map((profile) => {
            const copy = typeof profile.toObject === "function" ? profile.toObject() : { ...profile };
            delete copy.pinHash;
            return copy;
          });
        }
        return ret;
      },
    },
  }
);

// Keep only refresh tokens that have not expired.
userSchema.methods.pruneRefreshTokens = function pruneRefreshTokens() {
  const now = Date.now();
  this.refreshTokens = (this.refreshTokens || []).filter(
    (token) => token.expiresAt && token.expiresAt.getTime() > now
  );
};

export const User = mongoose.model("User", userSchema);
export default User;
