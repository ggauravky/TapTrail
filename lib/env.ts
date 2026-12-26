import "server-only";
import { z } from "zod";

const schema = z.object({
  NEXT_PUBLIC_APP_URL: z.url({ protocol: /^https?$/ }),
  DATABASE_URL: z.string().startsWith("postgres"),
  UPSTASH_REDIS_REST_URL: z.url({ protocol: /^https$/ }),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1),
  TURNSTILE_SECRET_KEY: z.string().min(1),
  VISITOR_HASH_SECRET: z.string().min(32),
  /** Empty means the daily job is off: app/api/cron/daily. */
  CRON_SECRET: z.string().default(""),
  /** Google Safe Browsing. Empty means new addresses are not checked there. */
  SAFE_BROWSING_API_KEY: z.string().default(""),
  /** Comma-separated. Empty means nobody is an admin. */
  ADMIN_EMAILS: z.string().default(""),
});

let cached: z.infer<typeof schema> | undefined;

/** A preview answers on its own address, so its short links must use it too. */
function appUrl(): string | undefined {
  const host = process.env.VERCEL_BRANCH_URL ?? process.env.VERCEL_URL;
  return process.env.VERCEL_ENV === "preview" && host
    ? `https://${host}`
    : process.env.NEXT_PUBLIC_APP_URL;
}

/** Server settings, checked on first use so a build needs no secrets. */
export function env() {
  if (cached) return cached;
  const result = schema.safeParse({ ...process.env, NEXT_PUBLIC_APP_URL: appUrl() });
  if (!result.success) {
    const names = result.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Missing or invalid environment variables: ${names}`);
  }
  return (cached = result.data);
}
