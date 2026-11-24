import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, "../../");

// Load server/.env regardless of the current working directory.
dotenv.config({ path: path.join(serverRoot, ".env"), quiet: true });

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  isProduction: (process.env.NODE_ENV || "development") === "production",
  port: Number(process.env.PORT || 5000),
  clientUrl: process.env.CLIENT_URL || "http://localhost:5173",
  clientUrls: (process.env.CLIENT_URL || "http://localhost:5173")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean),
  mongoUri: process.env.MONGO_URI || process.env.MONGODB_URI || "",
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || "",
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || "",
  accessTokenTtl: process.env.ACCESS_TOKEN_TTL || "15m",
  refreshTokenTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS || 7),
  cookieDomain: process.env.COOKIE_DOMAIN || undefined,
  storageProvider: (process.env.MEDIA_STORAGE_PROVIDER || "local").toLowerCase(),
  mediaLocalPath: path.resolve(serverRoot, process.env.MEDIA_LOCAL_PATH || "./uploads"),
  azureStorageConnectionString: process.env.AZURE_STORAGE_CONNECTION_STRING || "",
  azureStorageContainer: process.env.AZURE_STORAGE_CONTAINER || "",
  azureEmailConnectionString: process.env.AZURE_EMAIL_CONNECTION_STRING || "",
  azureEmailSender: process.env.AZURE_EMAIL_SENDER || "",
  ffmpegPath: process.env.FFMPEG_PATH || "ffmpeg",
  ffprobePath: process.env.FFPROBE_PATH || "ffprobe",
  uploadMaxBytes: Number(process.env.UPLOAD_MAX_BYTES || 2 * 1024 * 1024 * 1024),
  hlsSegmentTime: Number(process.env.HLS_SEGMENT_TIME || 6),
  logOtpToConsole:
    process.env.LOG_OTP_TO_CONSOLE !== "false" && !(process.env.NODE_ENV === "production"),
  exposeDevOtp:
    process.env.NODE_ENV !== "production" && process.env.EXPOSE_DEV_OTP === "true",
  serverRoot,
  uploadsRoot: path.resolve(serverRoot, process.env.MEDIA_LOCAL_PATH || "./uploads"),
};

/**
 * Validates the minimum configuration required to boot securely.
 * Missing JWT secrets in development fall back to clearly-labelled
 * development-only values so local work is not blocked, but production
 * refuses to start.
 */
export function validateEnv({ logger = console } = {}) {
  const problems = [];

  if (!env.mongoUri) {
    problems.push("MONGO_URI is missing");
  }

  const needsSecret = !env.jwtAccessSecret || !env.jwtRefreshSecret;
  if (needsSecret) {
    if (env.isProduction) {
      problems.push("JWT_ACCESS_SECRET and JWT_REFRESH_SECRET are required in production");
    } else {
      env.jwtAccessSecret = env.jwtAccessSecret || "dev-only-access-secret-change-me";
      env.jwtRefreshSecret = env.jwtRefreshSecret || "dev-only-refresh-secret-change-me";
      logger.warn(
        "[env] JWT secrets are not configured. Using insecure development defaults. " +
          "Set JWT_ACCESS_SECRET and JWT_REFRESH_SECRET in server/.env."
      );
    }
  }

  if (env.isProduction && env.storageProvider === "azure") {
    if (!env.azureStorageConnectionString || !env.azureStorageContainer) {
      problems.push(
        "MEDIA_STORAGE_PROVIDER=azure requires AZURE_STORAGE_CONNECTION_STRING and AZURE_STORAGE_CONTAINER"
      );
    }
  }

  if (problems.length > 0) {
    const error = new Error(`Invalid environment configuration: ${problems.join("; ")}`);
    error.code = "INVALID_ENV";
    throw error;
  }
}
