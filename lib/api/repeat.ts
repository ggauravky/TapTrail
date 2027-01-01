import "server-only";
import { createHash } from "node:crypto";
import type { Answer } from "@/lib/api/answers";
import { fail } from "@/lib/api/answers";
import { db } from "@/lib/db";
import { Prisma } from "@/lib/generated/prisma/client";

const KEY = /^[\x21-\x7e]{1,100}$/;
/** After this long, a request without an answer was cut off, and may run again. */
const STUCK = "1 minute";

const sha = (text: string) => createHash("sha256").update(text).digest("hex");

/**
 * Runs a request with an Idempotency-Key only once. A repeat gets the first answer. Requests
 * that failed may be sent again, also with other contents. `run` gets an id to
 * store with what it makes, so even a request that was cut off never makes two.
 */
export async function onlyOnce(ownerId: string, key: string | null, contents: string, run: (requestKey: string | null) => Promise<Answer>): Promise<Answer> {
  if (key === null) return run(null);
  if (!KEY.test(key)) return fail("bad_request", "The Idempotency-Key must be 1 to 100 letters, numbers or signs, without spaces.");
  const hash = sha(contents);
  const claimed = await db().$queryRaw<unknown[]>`
    INSERT INTO "ApiRequest" ("ownerId", "key", "hash") VALUES (${ownerId}, ${key}, ${hash})
    ON CONFLICT ("ownerId", "key") DO UPDATE SET "hash" = excluded."hash", "status" = NULL, "body" = NULL, "createdAt" = now()
      WHERE "ApiRequest"."status" >= 300
        OR ("ApiRequest"."status" IS NULL AND "ApiRequest"."hash" = excluded."hash" AND "ApiRequest"."createdAt" < now() - ${STUCK}::interval)
    RETURNING 1`;
  const where = { ownerId_key: { ownerId, key } };
  if (claimed.length === 0) {
    const before = await db().apiRequest.findUnique({ where, select: { hash: true, status: true, body: true } });
    if (before?.hash !== hash) return fail("key_reused", "This Idempotency-Key belongs to another request. Use a new key for a new link.");
    if (!before.status) return fail("request_running", "The first request with this Idempotency-Key is still running. Try again in a moment.", undefined, { "Retry-After": "2" });
    return { status: before.status, body: before.body, headers: { "Idempotency-Replayed": "true" } };
  }
  const requestKey = sha(JSON.stringify([ownerId, key, hash])).slice(0, 32).replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
  let status = 500;
  let body: unknown = null;
  try {
    const answer = await run(requestKey);
    ({ status, body } = answer);
    return answer;
  } finally {
    // An error says nothing that is worth keeping.
    await db().apiRequest.update({ where, data: { status, body: status < 300 ? (body as Prisma.InputJsonValue) : Prisma.DbNull } });
  }
}
