/**
 * Test environment. These variables must be set before src/config/env.js is
 * imported, which is why Vitest loads this file ahead of every test module.
 *
 * dotenv does not override existing process.env values, so the development
 * values in server/.env cannot leak into a test run.
 */
process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret-do-not-use-outside-tests";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-do-not-use-outside-tests";
process.env.LOG_OTP_TO_CONSOLE = "false";
// Makes the generated OTP visible to the API response so the flow is testable
// without an inbox. This branch is disabled in production by env.js.
process.env.EXPOSE_DEV_OTP = "true";
process.env.CLIENT_URL = "http://localhost:5173";
// Keeps generated media inside a disposable folder instead of the real
// uploads directory used by the development server.
process.env.MEDIA_LOCAL_PATH = "./tmp/test-media";
