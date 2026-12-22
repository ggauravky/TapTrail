import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { defineConfig } from "vitest/config";

// `npm run test:db` also uses the Neon dev branch from .env.local.
const withDatabase = process.env.TEST_DB === "1";
if (withDatabase) config({ path: ".env.local", quiet: true });

const path = (file: string) => fileURLToPath(new URL(file, import.meta.url));

export default defineConfig({
  resolve: { alias: { "@": path("."), "server-only": path("tests/empty.ts") } },
  test: {
    include: [withDatabase ? "tests/**/*.dbtest.ts" : "tests/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
