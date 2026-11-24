import mongoose from "mongoose";

const otpSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    purpose: {
      type: String,
      enum: ["verify_email", "password_reset"],
      default: "verify_email",
    },
    hashedOtp: { type: String, required: true },
    expiresAt: {
      type: Date,
      required: true,
      // MongoDB TTL index removes expired documents automatically.
      index: { expires: 0 },
    },
    attempts: { type: Number, default: 0 },
    consumedAt: { type: Date, default: null },
    lastSentAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

otpSchema.index({ email: 1, purpose: 1, createdAt: -1 });

export const Otp = mongoose.model("Otp", otpSchema);
export default Otp;
