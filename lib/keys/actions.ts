"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { hashKey, newKey } from "@/lib/keys/key";
import { CONNECTIONS_MAX, KEY_NAME_MAX, KEYS_MAX } from "@/lib/keys/limits";
import { allowed } from "@/lib/security/rate-limit";
import { verifyTurnstile } from "@/lib/security/turnstile";

export type KeyState = {
  ok?: boolean;
  message?: string;
  error?: string;
  /** The new key. This reply is the only place it ever appears. */
  key?: string;
  name?: string;
  at?: number;
};

const nameSchema = z.string().trim().min(1).max(KEY_NAME_MAX);
const text = (data: FormData, name: string) => {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
};

export async function createKey(_: KeyState, data: FormData): Promise<KeyState> {
  const userId = await requireUserId();
  const no = (state: Pick<KeyState, "message" | "error">): KeyState => ({ ...state, at: Date.now() });

  const name = nameSchema.safeParse(text(data, "name").replace(/\s+/g, " "));
  if (!name.success) return no({ error: `Give the key a name, up to ${KEY_NAME_MAX} characters.` });

  try {
    if (!(await allowed("keyDay", userId))) return no({ message: "That was a lot of new keys for one day. Try again tomorrow." });
    // An assistant cannot pass this check later, so the person does it here once.
    const checked = await verifyTurnstile(text(data, "cf-turnstile-response"), "create-link");
    if (!checked && !(await allowed("uncheckedKeyDay", userId))) {
      return no({
        message: "The browser check did not run, so no more keys today. Allow challenges.cloudflare.com in your ad blocker, then reload.",
      });
    }

    const key = newKey();
    const problem = await db().$transaction(async (tx) => {
      await tx.user.createMany({ data: { id: userId }, skipDuplicates: true });
      // Holds the account, so two forms at once cannot both take the last place.
      const [user] = await tx.$queryRaw<{ closed: boolean }[]>`
        SELECT "blockedAt" IS NOT NULL OR "deletedAt" IS NOT NULL AS "closed" FROM "User" WHERE "id" = ${userId} FOR UPDATE
      `;
      if (!user || user.closed) return "TapTrail blocked or deleted your account, so you cannot make keys.";
      if ((await tx.apiKey.count({ where: { ownerId: userId, clientId: null, revokedAt: null } })) >= KEYS_MAX) {
        return `You can have ${KEYS_MAX} keys. Revoke one first.`;
      }
      await tx.apiKey.create({ data: { ownerId: userId, name: name.data, hash: hashKey(key), ending: key.slice(-4) } });
      return null;
    });
    if (problem) return no({ message: problem });

    revalidatePath("/dashboard/assistants");
    return { ok: true, key, name: name.data, at: Date.now() };
  } catch (error) {
    await reportError("Create key", error);
    return no({ message: "TapTrail could not make a key. Try again in a moment." });
  }
}

/** Has no limit of its own: stopping a leaked key must always work. */
export async function revokeKey(id: string): Promise<KeyState> {
  const userId = await requireUserId();
  if (!z.uuid().safeParse(id).success) return { message: "This key was not found.", at: Date.now() };
  try {
    await db().apiKey.updateMany({ where: { id, ownerId: userId, revokedAt: null }, data: { revokedAt: new Date() } });
    revalidatePath("/dashboard/assistants");
    // One that is already gone was revoked in another tab, which is what they wanted.
    return { ok: true, message: "Key revoked.", at: Date.now() };
  } catch (error) {
    await reportError("Revoke key", error);
    return { message: "TapTrail could not revoke the key. Try again in a moment.", at: Date.now() };
  }
}

/** Stops an app that signs in, or lets it in again. The database is asked for every request, so both work at once. */
export async function setConnected(id: string, on: boolean): Promise<KeyState> {
  const userId = await requireUserId();
  if (!z.uuid().safeParse(id).success) return { message: "This app was not found.", at: Date.now() };
  try {
    const problem = await db().$transaction(async (tx) => {
      if (on) {
        // Holds the account, so two tabs at once cannot both take the last place.
        await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
        const active = await tx.apiKey.count({ where: { ownerId: userId, clientId: { not: null }, revokedAt: null } });
        if (active >= CONNECTIONS_MAX) return `You can have ${CONNECTIONS_MAX} connected apps. Disconnect one first.`;
      }
      await tx.apiKey.updateMany({
        where: { id, ownerId: userId, clientId: { not: null }, revokedAt: on ? { not: null } : null },
        data: { revokedAt: on ? null : new Date() },
      });
      return null;
    });
    if (problem) return { message: problem, at: Date.now() };
    revalidatePath("/dashboard/assistants");
    return { ok: true, message: on ? "App allowed again." : "App disconnected.", at: Date.now() };
  } catch (error) {
    await reportError("Change connection", error);
    return { message: "TapTrail could not change this app. Try again in a moment.", at: Date.now() };
  }
}
