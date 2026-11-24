import { env } from "../config/env.js";
import { Otp } from "../models/Otp.js";
import { ApiError } from "../utils/ApiError.js";
import { generateOtp, hashOtp, otpPolicy, safeEqualHex } from "../utils/otp.js";
import { sendOtpEmail } from "./email.service.js";

/**
 * Creates and delivers a fresh OTP for an email/purpose pair.
 * Enforces a resend cooldown to prevent mail bombing.
 */
export async function requestOtp({ email, name, purpose = "verify_email" }) {
  const normalizedEmail = String(email).toLowerCase().trim();

  const latest = await Otp.findOne({ email: normalizedEmail, purpose }).sort({ createdAt: -1 });
  if (latest) {
    const elapsedSeconds = (Date.now() - new Date(latest.lastSentAt).getTime()) / 1000;
    const remaining = Math.ceil(otpPolicy.resendCooldownSeconds - elapsedSeconds);
    if (remaining > 0) {
      throw new ApiError(429, `Please wait ${remaining}s before requesting another code`, {
        code: "OTP_COOLDOWN",
        details: [{ field: "cooldown", message: String(remaining) }],
      });
    }
  }

  // Only one active code per email/purpose.
  await Otp.deleteMany({ email: normalizedEmail, purpose, consumedAt: null });

  const otp = generateOtp();
  const now = Date.now();
  const expiresAt = new Date(now + otpPolicy.ttlMinutes * 60 * 1000);

  await Otp.create({
    email: normalizedEmail,
    purpose,
    hashedOtp: hashOtp(otp),
    expiresAt,
    attempts: 0,
    lastSentAt: new Date(now),
  });

  const delivery = await sendOtpEmail({
    to: normalizedEmail,
    name,
    otp,
    purpose,
  });

  return {
    expiresAt,
    expiresInSeconds: otpPolicy.ttlMinutes * 60,
    cooldownSeconds: otpPolicy.resendCooldownSeconds,
    delivered: delivery.delivered,
    provider: delivery.provider,
    // Development-only escape hatch so the OTP flow is testable without mail.
    ...(env.exposeDevOtp ? { devOtp: otp } : {}),
  };
}

/**
 * Validates an OTP without consuming it. Attempts are incremented on failure
 * and the code is locked after the maximum number of tries.
 */
export async function assertValidOtp({ email, otp, purpose = "verify_email" }) {
  const normalizedEmail = String(email).toLowerCase().trim();

  const record = await Otp.findOne({ email: normalizedEmail, purpose, consumedAt: null }).sort({
    createdAt: -1,
  });

  if (!record) {
    throw ApiError.badRequest("No active code found. Request a new one.", {
      code: "OTP_NOT_FOUND",
    });
  }

  if (record.expiresAt.getTime() < Date.now()) {
    throw ApiError.badRequest("That code has expired. Request a new one.", {
      code: "OTP_EXPIRED",
    });
  }

  if (record.attempts >= otpPolicy.maxAttempts) {
    throw new ApiError(429, "Too many incorrect attempts. Request a new code.", {
      code: "OTP_LOCKED",
    });
  }

  const matches = safeEqualHex(record.hashedOtp, hashOtp(otp));
  if (!matches) {
    record.attempts += 1;
    await record.save();
    const remaining = Math.max(0, otpPolicy.maxAttempts - record.attempts);
    throw ApiError.badRequest(
      remaining > 0
        ? `Incorrect code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
        : "Too many incorrect attempts. Request a new code.",
      { code: "OTP_INVALID" }
    );
  }

  return record;
}

export async function consumeOtp(record) {
  record.consumedAt = new Date();
  await record.save();
}
