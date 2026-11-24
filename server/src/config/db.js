import mongoose from "mongoose";
import dns from "node:dns";
import { env } from "./env.js";

// Some Windows/ISP DNS resolvers cannot resolve MongoDB Atlas SRV records.
// This only affects the Atlas seeding path and is safe for other hosts.
try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Ignore on runtimes that do not support this option.
}

/**
 * Atlas connection strings pasted by hand sometimes contain an unescaped
 * special character (most commonly "@") inside the password. Mongoose then
 * reports "Invalid connection string". Rebuild the URI with properly
 * percent-encoded credentials so a valid password still works.
 *
 * The function never logs the credentials.
 */
export function normalizeMongoUri(uri) {
  if (!uri) return uri;

  const match = uri.match(/^(mongodb(?:\+srv)?:\/\/)(.+)$/);
  if (!match) return uri;

  const [, scheme, rest] = match;
  const atIndex = rest.lastIndexOf("@");
  if (atIndex === -1) return uri;

  const credentials = rest.slice(0, atIndex);
  const hostAndOptions = rest.slice(atIndex + 1);
  const colonIndex = credentials.indexOf(":");
  if (colonIndex === -1) return uri;

  const rawUser = credentials.slice(0, colonIndex);
  const rawPassword = credentials.slice(colonIndex + 1);

  const safeDecode = (value) => {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  };

  // Decode first so an already-encoded URI is not double encoded.
  const user = encodeURIComponent(safeDecode(rawUser));
  const password = encodeURIComponent(safeDecode(rawPassword));

  return `${scheme}${user}:${password}@${hostAndOptions}`;
}

let listenersRegistered = false;

function registerConnectionEvents(logger) {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on("connected", () => logger.info("[db] MongoDB connected"));
  mongoose.connection.on("disconnected", () => logger.warn("[db] MongoDB disconnected"));
  mongoose.connection.on("reconnected", () => logger.info("[db] MongoDB reconnected"));
  mongoose.connection.on("error", (error) => {
    // Never includes the connection string, so credentials stay private.
    logger.error(`[db] MongoDB error: ${error.message}`);
  });
}

/**
 * Connect to MongoDB. Returns the mongoose connection.
 * Throws with a sanitized message on failure.
 */
export async function connectDB({ logger = console, uri = env.mongoUri } = {}) {
  if (!uri) {
    throw new Error("MONGO_URI is missing from server/.env");
  }
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  registerConnectionEvents(logger);

  const normalizedUri = normalizeMongoUri(uri);
  logger.info("[db] Connecting to MongoDB...");

  try {
    await mongoose.connect(normalizedUri, {
      serverSelectionTimeoutMS: 12000,
      connectTimeoutMS: 15000,
      socketTimeoutMS: 45000,
      maxPoolSize: 10,
      autoIndex: !env.isProduction,
    });

    const { name, host } = mongoose.connection;
    logger.info(`[db] Connected to database "${name}" on ${host}`);
    return mongoose.connection;
  } catch (error) {
    const message = String(error?.message || error);
    if (/whitelist|IP that isn't whitelisted|Could not connect to any servers/i.test(message)) {
      throw new Error(
        "MongoDB Atlas refused the connection. Add this machine's public IP to the " +
          "Atlas project's Network Access allow-list (or use 0.0.0.0/0 for development), then restart the server."
      );
    }
    throw new Error(`MongoDB connection failed: ${message}`);
  }
}

/** Attempt to reconnect in the background without crashing the API. */
export async function ensureDatabase({ logger = console } = {}) {
  try {
    await connectDB({ logger });
    return true;
  } catch (error) {
    logger.error(`[db] ${error.message}`);
    return false;
  }
}

export function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}

export function databaseStatus() {
  const states = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting",
  };
  return {
    status: states[mongoose.connection.readyState] || "unknown",
    readyState: mongoose.connection.readyState,
    name: mongoose.connection.name || null,
  };
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export default connectDB;
