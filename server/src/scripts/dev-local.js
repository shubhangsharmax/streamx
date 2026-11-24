/**
 * Zero-configuration local development server.
 *
 * Starts an in-memory MongoDB, boots the regular API against it and seeds the
 * catalogue (real FFmpeg demo media included). Everything behaves exactly
 * like a production run except that the data lives in memory and disappears
 * when the process stops.
 *
 * Usage:
 *   npm run dev:local              (API on http://localhost:5000 + seeded data)
 *   npm run dev:local -- --skip-media
 */
import { MongoMemoryServer } from "mongodb-memory-server";

const mongo = await MongoMemoryServer.create();
const uri = mongo.getUri("streamx");

// `dotenv` never overrides an existing environment variable, so this value
// takes precedence over server/.env for the whole process.
process.env.MONGO_URI = uri;

console.log(`[dev-local] In-memory MongoDB ready at ${uri}`);

// Connect before the API boots so both use the same mongoose connection.
const { connectDB } = await import("../config/db.js");
await connectDB({ logger: console });

await import("../index.js");
console.log("[dev-local] API starting — seeding the catalogue in the background…");

const { runSeed } = await import("./seed.js");
runSeed({ disconnect: false }).catch((error) => {
  console.error(`[dev-local] Seed failed: ${error.message}`);
});

const shutdown = async () => {
  await mongo.stop().catch(() => {});
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
