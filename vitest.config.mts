import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { defineConfig } from "vitest/config";

// `npm run test:db` and `npm run test:load` use the test database in .env.local.
const load = process.env.TEST_LOAD === "1";
const withDatabase = load || process.env.TEST_DB === "1";
if (withDatabase) config({ path: ".env.local", quiet: true });

const path = (file: string) => fileURLToPath(new URL(file, import.meta.url));

export default defineConfig({
  resolve: { alias: { "@": path("."), "server-only": path("tests/empty.ts") } },
  test: {
    include: [`tests/**/*.${load ? "loadtest" : withDatabase ? "dbtest" : "test"}.ts`],
    testTimeout: load ? 90_000 : 30_000,
    hookTimeout: 30_000,
  },
});
