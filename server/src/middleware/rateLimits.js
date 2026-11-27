import rateLimit from "express-rate-limit";
import { env } from "../config/env.js";

function handler(message) {
  return (req, res) => {
    res.status(429).json({
      success: false,
      message,
      code: "RATE_LIMITED",
    });
  };
}

const shared = {
  standardHeaders: "draft-8",
  legacyHeaders: false,
  // Tests and local tooling should not be locked out by their own request volume.
  skip: () => env.nodeEnv === "test",
};

export const globalLimiter = rateLimit({
  ...shared,
  windowMs: 15 * 60 * 1000,
  limit: 600,
  handler: handler("Too many requests. Please slow down and try again shortly."),
});

export const authLimiter = rateLimit({
  ...shared,
  windowMs: 15 * 60 * 1000,
  limit: 30,
  handler: handler("Too many authentication attempts. Please try again in 15 minutes."),
});

export const otpLimiter = rateLimit({
  ...shared,
  windowMs: 10 * 60 * 1000,
  limit: 8,
  handler: handler("Too many verification codes requested. Please wait before trying again."),
});

export const loginLimiter = rateLimit({
  ...shared,
  windowMs: 15 * 60 * 1000,
  limit: 15,
  handler: handler("Too many login attempts. Please try again later."),
});

export const analyticsLimiter = rateLimit({
  ...shared,
  windowMs: 60 * 1000,
  limit: 120,
  handler: handler("Too many analytics events."),
});

export const pinLimiter = rateLimit({
  ...shared,
  windowMs: 10 * 60 * 1000,
  limit: 10,
  handler: handler("Too many PIN attempts. Please wait a few minutes and try again."),
});
