import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { io } from "next/cache";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { recentErrors, type ErrorEntry } from "@/lib/errors";
import { imageCredits } from "@/lib/images/cloudinary";
import { imagesOn } from "@/lib/images/limits";

/** Neon's free plan: 1 GB for each project (neon.com/docs/introduction/plans). */
const NEON_FREE_BYTES = 1e9;
/** Clerk's default for development instances (clerk.com/docs, managing environments). */
const CLERK_DEVELOPMENT_USERS = 100;
const TIMEOUT_MS = 5000;

type Usage = { used: number; limit: number | null };
export type Service = { up: boolean; ms: number | null; usage: Usage | null };

const DOWN: Service = { up: false, ms: null, usage: null };

async function check(read: () => Promise<Usage | null>): Promise<Service> {
  const start = performance.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const usage = await Promise.race([
      read(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Timeout")), TIMEOUT_MS);
      }),
    ]);
    return { up: true, ms: Math.round(performance.now() - start), usage };
  } catch {
    return DOWN;
  } finally {
    clearTimeout(timer);
  }
}

const database = () =>
  check(async () => {
    const [row] = await db().$queryRaw<{ bytes: number }[]>`
      SELECT pg_database_size(current_database())::float8 AS "bytes"`;
    return { used: row.bytes, limit: NEON_FREE_BYTES };
  });

/** Redis reports its own size and the limit of its plan. */
const cacheServer = () =>
  check(async () => {
    const { UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN } = env();
    const reply = await fetch(UPSTASH_REDIS_REST_URL, {
      method: "POST",
      headers: { authorization: `Bearer ${UPSTASH_REDIS_REST_TOKEN}` },
      body: JSON.stringify(["INFO"]),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!reply.ok) throw new Error("Redis did not answer");
    const { result } = (await reply.json()) as { result?: unknown };
    const read = (name: string) => {
      const found = new RegExp(`^${name}:(\\d+)`, "m").exec(String(result));
      return found ? Number(found[1]) : null;
    };
    const used = read("total_data_size");
    return used === null ? null : { used, limit: read("max_data_size") };
  });

const accounts = () =>
  check(async () => {
    const { users } = await clerkClient();
    const development = process.env.CLERK_SECRET_KEY?.startsWith("sk_test_") ?? false;
    return { used: await users.getCount(), limit: development ? CLERK_DEVELOPMENT_USERS : null };
  });

export async function getHealth() {
  await io();
  const [postgres, redis, clerk, images, errors] = await Promise.all([
    database(),
    cacheServer(),
    accounts(),
    imagesOn() ? check(imageCredits) : null,
    recentErrors().catch((): ErrorEntry[] | null => null),
  ]);
  return { postgres, redis, clerk, images, errors };
}
