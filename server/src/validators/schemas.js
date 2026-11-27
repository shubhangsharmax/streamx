import { z } from "zod";

const objectId = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid identifier");

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(5, "Email is required")
  .max(254)
  .email("Please provide a valid email address");

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password must be at most 72 characters")
  .regex(/[A-Za-z]/, "Password must contain a letter")
  .regex(/[0-9]/, "Password must contain a number");

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required").max(72),
});

export const sendOtpSchema = z.object({
  email: emailSchema,
  purpose: z.enum(["verify_email", "password_reset"]).default("verify_email"),
});

export const verifyOtpSchema = z.object({
  email: emailSchema,
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6 digit code"),
  purpose: z.enum(["verify_email", "password_reset"]).default("verify_email"),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .object({
    email: emailSchema.optional(),
    otp: z.string().trim().regex(/^\d{6}$/, "Enter the 6 digit code").optional(),
    resetToken: z.string().min(10).optional(),
    password: passwordSchema,
  })
  .refine((value) => Boolean(value.resetToken) || Boolean(value.email && value.otp), {
    message: "Provide a reset token, or the email and OTP code",
    path: ["resetToken"],
  });

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(60).default(12),
});

export const videoListQuerySchema = listQuery.extend({
  search: z.string().trim().max(120).optional(),
  q: z.string().trim().max(120).optional(),
  genre: z.string().trim().max(60).optional(),
  type: z.enum(["movie", "series"]).optional(),
  year: z.coerce.number().int().min(1888).max(2100).optional(),
  sort: z.enum(["newest", "oldest", "title", "rating", "year", "views", "trending"]).optional(),
  featured: z.enum(["true", "false"]).optional(),
  includeUnpublished: z.enum(["true", "false"]).optional(),
});

export const videoIdParamSchema = z.object({ id: objectId });

export const historyUpsertSchema = z.object({
  videoId: objectId,
  progress: z.coerce.number().min(0).max(60 * 60 * 12).optional(),
  duration: z.coerce.number().min(0).max(60 * 60 * 12).optional(),
  completed: z.boolean().optional(),
});

export const analyticsEventSchema = z.object({
  videoId: objectId,
  sessionId: z.string().trim().min(6).max(120),
  type: z.enum([
    "playback_start",
    "playback_pause",
    "playback_complete",
    "buffer_start",
    "buffer_end",
    "playback_error",
    "quality_change",
    "progress",
    "seek",
  ]),
  position: z.coerce.number().min(0).max(60 * 60 * 24).optional(),
  duration: z.coerce.number().min(0).max(60 * 60 * 24).optional(),
  quality: z.string().trim().max(20).optional(),
  bufferDuration: z.coerce.number().min(0).max(600).optional(),
  message: z.string().trim().max(500).optional(),
});

export const adminVideoCreateSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(160),
  description: z.string().trim().min(10, "Description must be at least 10 characters").max(3000),
  genre: z.string().trim().min(1, "Genre is required").max(60),
  contentType: z.enum(["movie", "series"]).default("movie"),
  releaseYear: z.coerce.number().int().min(1888).max(2100),
  rating: z.coerce.number().min(0).max(10).optional(),
  maturityRating: z.enum(["G", "PG", "PG-13", "R", "TV-14", "TV-MA", "NR"]).optional(),
  featured: z.enum(["true", "false"]).optional(),
  published: z.enum(["true", "false"]).optional(),
  downloadable: z.enum(["true", "false"]).optional(),
  cast: z.string().max(500).optional(),
  tags: z.string().max(300).optional(),
});

export const adminVideoUpdateSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  description: z.string().trim().min(10).max(3000).optional(),
  genre: z.string().trim().min(1).max(60).optional(),
  contentType: z.enum(["movie", "series"]).optional(),
  releaseYear: z.coerce.number().int().min(1888).max(2100).optional(),
  rating: z.coerce.number().min(0).max(10).nullable().optional(),
  maturityRating: z.enum(["G", "PG", "PG-13", "R", "TV-14", "TV-MA", "NR"]).optional(),
  featured: z.boolean().optional(),
  published: z.boolean().optional(),
  downloadable: z.boolean().optional(),
  cast: z.array(z.string().trim().max(80)).max(30).optional(),
  tags: z.array(z.string().trim().max(40)).max(20).optional(),
});

const maturityLimitSchema = z.enum(["G", "PG", "PG-13", "TV-14", "R", "TV-MA", "NR", "all"]);

const pinSchema = z
  .string()
  .trim()
  .regex(/^\d{4,12}$/, "The PIN must be 4 to 12 digits");

export const profileCreateSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(40),
  avatarColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  avatarUrl: z.string().trim().max(500).optional(),
  isKids: z.boolean().optional(),
  maturityLimit: maturityLimitSchema.optional(),
  language: z.string().trim().min(2).max(12).optional(),
  autoplayNext: z.boolean().optional(),
  preferredQuality: z.enum(["auto", "360p", "480p", "720p"]).optional(),
  pin: pinSchema.optional(),
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  avatarColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  avatarUrl: z.string().trim().max(500).optional(),
  isKids: z.boolean().optional(),
  maturityLimit: maturityLimitSchema.optional(),
  language: z.string().trim().min(2).max(12).optional(),
  autoplayNext: z.boolean().optional(),
  preferredQuality: z.enum(["auto", "360p", "480p", "720p"]).optional(),
  // `pin: null` removes the PIN; a new PIN requires `currentPin` when one is set.
  pin: z.union([pinSchema, z.null()]).optional(),
  currentPin: z.string().trim().max(12).optional(),
});

export const profilePinSchema = z.object({
  pin: pinSchema,
});

export const profileIdParamSchema = z.object({ profileId: objectId });

export default {
  registerSchema,
  loginSchema,
  sendOtpSchema,
  verifyOtpSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  videoListQuerySchema,
  videoIdParamSchema,
  historyUpsertSchema,
  analyticsEventSchema,
  adminVideoCreateSchema,
  adminVideoUpdateSchema,
  profileCreateSchema,
  profileUpdateSchema,
  profilePinSchema,
  profileIdParamSchema,
};
