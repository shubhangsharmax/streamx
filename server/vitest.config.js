import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globals: false,
    setupFiles: ["./tests/setup.js"],
    include: ["tests/**/*.test.js"],
    testTimeout: 30_000,
    hookTimeout: 180_000,
    // The integration suite shares one in-memory MongoDB instance.
    fileParallelism: false,
  },
});
