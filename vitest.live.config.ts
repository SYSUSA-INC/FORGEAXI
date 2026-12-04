import { defineConfig, mergeConfig } from "vitest/config";
import base from "./vitest.config";

/**
 * BL-EXTRACT-FIELDS — live AI runs, kept out of `npm test`: they call the
 * real model and cost money. `npm run eval:extract-fields` runs the
 * per-field accuracy check on the sample documents; it needs
 * ANTHROPIC_API_KEY and a test DATABASE_URL.
 */
export default mergeConfig(
  base,
  defineConfig({
    test: { include: ["tests/live/**/*.live.ts"], testTimeout: 600_000 },
  }),
);
