import { defineConfig } from "vitest/config";
import config from "./vitest.config";

export default defineConfig({
  ...config,
  test: {
    ...config.test,
    include: ["tests/contracts/QuestionRenderer.dotnet.test.tsx"],
    globalSetup: ["./tests/contracts/buildGrader.ts"],
    testTimeout: 30_000,
  },
});
