import { createApp } from "./app.js";
import { env, validateEnv } from "./config/env.js";
import { connectDB, disconnectDB } from "./config/db.js";
import { ensureStorage } from "./services/storage.service.js";
import { logger } from "./utils/logger.js";

async function bootstrap() {
  try {
    validateEnv({ logger });
  } catch (error) {
    logger.error(error.message);
    process.exit(1);
  }

  await ensureStorage().catch((error) => {
    logger.warn(`[storage] Could not create media folders: ${error.message}`);
  });

  const app = createApp();

  const server = app.listen(env.port, () => {
    logger.info("--------------------------------");
    logger.info("       STREAMX BACKEND v1.0");
    logger.info("--------------------------------");
    logger.info(`Environment : ${env.nodeEnv}`);
    logger.info(`API         : http://localhost:${env.port}`);
    logger.info(`Health      : http://localhost:${env.port}/api/health`);
    logger.info(`Client URL  : ${env.clientUrls.join(", ")}`);
    logger.info(`Storage     : ${env.storageProvider}`);
    logger.info("--------------------------------");
  });

  try {
    await connectDB({ logger });
  } catch (error) {
    // The API stays up so /api/health can report the degraded state and the
    // frontend can show a meaningful message instead of a connection refused.
    logger.error(`[startup] ${error.message}`);
    logger.warn("[startup] API started without a database. Retrying every 30 seconds...");

    const retry = setInterval(async () => {
      try {
        await connectDB({ logger });
        clearInterval(retry);
        logger.info("[startup] Database connection restored");
      } catch {
        // Keep retrying quietly; the error is already logged by connectDB.
      }
    }, 30_000);
    retry.unref?.();
  }

  async function shutdown(signal) {
    logger.info(`[shutdown] Received ${signal}. Closing server...`);
    server.close(async () => {
      await disconnectDB().catch(() => {});
      process.exit(0);
    });
    // Force exit if connections hang.
    setTimeout(() => process.exit(1), 10_000).unref();
  }

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("unhandledRejection", (reason) => {
    logger.error("[unhandledRejection]", reason);
  });
  process.on("uncaughtException", (error) => {
    logger.error("[uncaughtException]", error);
    if (env.isProduction) process.exit(1);
  });
}

bootstrap();
