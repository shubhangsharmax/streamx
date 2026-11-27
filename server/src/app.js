import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import cookieParser from "cookie-parser";
import path from "node:path";

import { env } from "./config/env.js";
import { globalLimiter } from "./middleware/rateLimits.js";
import { mongoSanitize } from "./middleware/sanitize.js";
import { errorHandler, notFoundHandler } from "./middleware/error.js";
import authRoutes from "./routes/auth.routes.js";
import videoRoutes from "./routes/video.routes.js";
import watchlistRoutes from "./routes/watchlist.routes.js";
import historyRoutes from "./routes/history.routes.js";
import streamRoutes from "./routes/stream.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import analyticsRoutes from "./routes/analytics.routes.js";
import profileRoutes from "./routes/profile.routes.js";
import { health } from "./controllers/health.controller.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  if (env.isProduction) app.set("trust proxy", 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: false,
      crossOriginEmbedderPolicy: false,
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
      hsts: env.isProduction ? { maxAge: 31536000, includeSubDomains: true } : false,
    })
  );

  // The player and the admin console do not need any device capability.
  app.use((req, res, next) => {
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), interest-cohort=()");
    next();
  });

  app.use(
    cors({
      origin(origin, callback) {
        // Same-origin / server-to-server requests have no Origin header.
        if (!origin) return callback(null, true);
        if (env.clientUrls.includes(origin)) return callback(null, true);
        // Local development convenience for alternative Vite ports.
        if (!env.isProduction && /^http:\/\/localhost:\d+$/.test(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "x-streamx-profile"],
      exposedHeaders: ["Content-Length", "Content-Range", "Accept-Ranges"],
      maxAge: 86400,
    })
  );

  app.use(compression());
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true, limit: "2mb" }));
  app.use(cookieParser());
  app.use(mongoSanitize);

  // Public thumbnails/posters only. Originals and HLS files are never served
  // from a directory listing; they are streamed through authorised routes.
  app.use(
    "/media/public",
    express.static(path.join(env.uploadsRoot, "public"), {
      maxAge: "30d",
      immutable: true,
      fallthrough: true,
      index: false,
      dotfiles: "deny",
      setHeaders(res) {
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      },
    })
  );

  app.use("/api", globalLimiter);

  app.get("/", (_req, res) => {
    res.status(200).json({
      success: true,
      message: "Welcome to the StreamX API",
      version: "2.0.0",
      documentation: "/api",
      endpoints: {
        health: "/api/health",
        auth: "/api/auth",
        profiles: "/api/profiles",
        videos: "/api/videos",
        stream: "/api/stream/:videoId",
        watchlist: "/api/watchlist",
        history: "/api/history",
        analytics: "/api/analytics/events",
        admin: "/api/admin",
      },
    });
  });

  app.get("/api", (_req, res) => {
    res.status(200).json({
      success: true,
      message: "StreamX API v2.0",
      data: {
        auth: [
          "POST /api/auth/register",
          "POST /api/auth/login",
          "POST /api/auth/send-otp",
          "POST /api/auth/verify-otp",
          "POST /api/auth/refresh",
          "POST /api/auth/logout",
          "POST /api/auth/forgot-password",
          "POST /api/auth/reset-password",
          "GET /api/auth/me",
          "GET /api/auth/sessions",
          "POST /api/auth/sessions/revoke-others",
        ],
        profiles: [
          "GET /api/profiles",
          "POST /api/profiles",
          "PATCH /api/profiles/:profileId",
          "DELETE /api/profiles/:profileId",
          "POST /api/profiles/:profileId/pin",
        ],
        videos: [
          "GET /api/videos",
          "GET /api/videos/featured",
          "GET /api/videos/trending",
          "GET /api/videos/recommended",
          "GET /api/videos/search?q=",
          "GET /api/videos/genre/:genre",
          "GET /api/videos/:id",
        ],
        streaming: [
          "GET /api/stream/:videoId",
          "GET /api/stream/:videoId/master.m3u8",
          "GET /api/stream/:videoId/:quality/:file",
          "GET /api/stream/:videoId/download",
        ],
        user: ["GET /api/watchlist", "GET /api/history", "GET /api/auth/me"],
        admin: ["GET /api/admin/dashboard", "GET /api/admin/videos", "POST /api/admin/videos"],
      },
    });
  });

  app.get("/api/health", health);

  app.use("/api/auth", authRoutes);
  app.use("/api/profiles", profileRoutes);
  app.use("/api/videos", videoRoutes);
  app.use("/api/watchlist", watchlistRoutes);
  app.use("/api/history", historyRoutes);
  app.use("/api/stream", streamRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/analytics", analyticsRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp;
