import { loadTestEnvironment } from "./scripts/lib/test-env.ts";
import { defineConfig, mergeConfig } from "vitest/config";
import base from "./vitest.config.ts";

// Only the ignored test file is loaded here; never implicitly load app credentials.
loadTestEnvironment();
if (!process.env.TEST_DATABASE_URL)
  console.warn(
    "NOT RUN: real PostgreSQL integration tests require a separate local TEST_DATABASE_URL ending in _test. Docker/psql are not required for unit tests.",
  );
export default mergeConfig(
  base,
  defineConfig({
    test: {
      include: ["src/tests/integration/**/*.test.ts"],
      exclude: ["src/tests/unit/**", "src/tests/frontend/**"],
      fileParallelism: false,
      testTimeout: 15000,
      hookTimeout: 30000,
    },
  }),
);
