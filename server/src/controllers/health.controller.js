import { asyncHandler } from "../utils/asyncHandler.js";
import { databaseStatus, isDatabaseConnected } from "../config/db.js";
import { emailDeliveryStatus } from "../services/email.service.js";
import { isAzureEnabled, ensureStorage } from "../services/storage.service.js";
import { queueStatus } from "../services/transcodeQueue.service.js";
import { env } from "../config/env.js";

export const health = asyncHandler(async (_req, res) => {
  const connected = isDatabaseConnected();
  const db = databaseStatus();

  try {
    await ensureStorage();
  } catch {
    // Storage creation failures should not mask database state.
  }

  res.status(connected ? 200 : 503).json({
    success: connected,
    message: connected ? "StreamX API is running" : "StreamX API is running but the database is unavailable",
    data: {
      status: connected ? "ok" : "degraded",
      environment: env.nodeEnv,
      uptimeSeconds: Math.round(process.uptime()),
      version: process.env.npm_package_version || "1.0.0",
      database: db,
      services: {
        email: emailDeliveryStatus(),
        storage: {
          provider: env.storageProvider,
          azureConfigured: isAzureEnabled()
            ? Boolean(env.azureStorageConnectionString && env.azureStorageContainer)
            : null,
        },
        transcoding: queueStatus(),
      },
      timestamp: new Date().toISOString(),
    },
  });
});

export default health;
