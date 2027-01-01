"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { LIFETIMES, TOKEN_NAME_MAX, TOKENS_MAX } from "@/lib/api/limits";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { API_PREFIX, hashKey, newKey } from "@/lib/keys/key";
import { isPaused, PAUSED } from "@/lib/security/pauses";
import { allowed } from "@/lib/security/rate-limit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { actingSpace, Denied, hold } from "@/lib/teams/space";

export type TokenState = {
  ok?: boolean;
  message?: string;
  error?: string;
  /** The new key. This reply is the only place it ever appears. */
  key?: string;
  name?: string;
  at?: number;
};

const schema = z.object({
  name: z.string().transform((name) => name.replace(/\s+/g, " ").trim()).pipe(z.string().min(1).max(TOKEN_NAME_MAX)),
  canWrite: z.enum(["read", "write"]).transform((access) => access === "write"),
  days: z.coerce.number().refine((days) => (LIFETIMES as readonly number[]).includes(days)),
});
const DAY_MS = 86_400_000;

export async function createToken(_: TokenState, data: FormData): Promise<TokenState> {
  const no = (state: Pick<TokenState, "message" | "error">): TokenState => ({ ...state, at: Date.now() });
  const space = await actingSpace("manage", data.get("space"));
  if ("refused" in space) return no({ message: space.refused });
  const wish = schema.safeParse({ name: data.get("name"), canWrite: data.get("access"), days: data.get("days") });
  if (!wish.success) return no({ error: `Give the key a name, up to ${TOKEN_NAME_MAX} characters.` });
  const { name, canWrite, days } = wish.data;
  try {
    if (await isPaused("apiKeys")) return no({ message: PAUSED.apiKeys });
    if (!(await allowed("keyDay", space.userId))) return no({ message: "That was a lot of new keys for one day. Try again tomorrow." });
    // A program cannot pass this check later, so the person does it here once.
    const turnstile = data.get("cf-turnstile-response");
    const checked = await verifyTurnstile(typeof turnstile === "string" ? turnstile : "", "create-link");
    if (!checked && !(await allowed("uncheckedKeyDay", space.userId))) {
      return no({ message: "The browser check did not run, so no more keys today. Allow challenges.cloudflare.com in your ad blocker, then reload." });
    }
    const key = newKey(API_PREFIX);
    const problem = await db().$transaction(async (tx) => {
      await hold(tx, space, "manage");
      await tx.user.createMany({ data: { id: space.id }, skipDuplicates: true });
      // Holds the account, so two forms at once cannot both take the last place.
      const [owner] = await tx.$queryRaw<{ closed: boolean }[]>`
        SELECT "blockedAt" IS NOT NULL OR "deletedAt" IS NOT NULL AS "closed" FROM "User" WHERE "id" = ${space.id} FOR UPDATE`;
      if (!owner || owner.closed) return "TapTrail blocked this account or team, so it cannot have keys.";
      const now = new Date();
      const active = { ownerId: space.id, revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] };
      if ((await tx.apiToken.count({ where: active })) >= TOKENS_MAX) return `There can be ${TOKENS_MAX} keys. Revoke one first.`;
      await tx.apiToken.create({
        data: { ownerId: space.id, madeBy: space.userId, name, hash: hashKey(key), ending: key.slice(-4), canWrite, expiresAt: days ? new Date(now.getTime() + days * DAY_MS) : null },
      });
      return null;
    });
    if (problem) return no({ message: problem });
    revalidatePath("/dashboard/api");
    return { ok: true, key, name, at: Date.now() };
  } catch (error) {
    if (error instanceof Denied) return no({ message: error.message });
    await reportError("Create API key", error);
    return no({ message: "TapTrail could not make a key. Try again in a moment." });
  }
}

/** Has no limit of its own and no pause: stopping a leaked key must always work. */
export async function revokeToken(id: string): Promise<TokenState> {
  const space = await actingSpace("manage");
  if ("refused" in space) return { message: space.refused, at: Date.now() };
  if (!z.uuid().safeParse(id).success) return { message: "This key was not found.", at: Date.now() };
  try {
    await db().apiToken.updateMany({ where: { id, ownerId: space.id, revokedAt: null }, data: { revokedAt: new Date() } });
    revalidatePath("/dashboard/api");
    return { ok: true, message: "Key revoked.", at: Date.now() };
  } catch (error) {
    await reportError("Revoke API key", error);
    return { message: "TapTrail could not revoke the key. Try again in a moment.", at: Date.now() };
  }
}
