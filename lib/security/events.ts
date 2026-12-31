import "server-only";
import { after } from "next/server";
import type { SecurityKind } from "@/lib/security/kinds";

/** Refusals are added up in memory and saved together, so an attack does not become an attack on the database. */
const WAIT_MS = process.env.NODE_ENV === "test" ? 0 : 3000;
const WAITING_MAX = 2000;

/** From this many in one hour, Sentry gets one message. */
const alarms: Partial<Record<SecurityKind, number>> = {
  flood: 5000,
  miss: 2000,
  wrongPassword: 500,
  passwordLink: 1,
  wrongKey: 500,
  signIn: 200,
  signInFailed: 50,
  register: 200,
  badAddress: 100,
};

type Entry = { kind: SecurityKind; userId: string; count: number };
let waiting = new Map<string, Entry>();
/** A server can stop before a planned save ran. After this time the next refusal plans a new one. */
const PLAN_MS = 15_000;
let plannedUntil = 0;

function add({ kind, userId, count }: Entry): void {
  const key = `${kind} ${userId}`;
  const known = waiting.get(key);
  if (known) known.count += count;
  else if (waiting.size < WAITING_MAX) waiting.set(key, { kind, userId, count });
}

/** Counts a refusal. Never holds up the answer and never fails. Only accounts are named, never visitors. */
export function note(kind: SecurityKind, userId = ""): void {
  add({ kind, userId, count: 1 });
  if (Date.now() < plannedUntil) return;
  plannedUntil = Date.now() + PLAN_MS;
  try {
    after(async () => {
      if (WAIT_MS) await new Promise((done) => setTimeout(done, WAIT_MS));
      plannedUntil = 0;
      await save();
    });
  } catch {
    plannedUntil = 0;
    // Not inside a request. The next one takes it along.
  }
}

async function save(): Promise<void> {
  // The same order everywhere, so two servers never wait for each other's rows.
  const entries = [...waiting.values()].sort((a, b) => (a.kind + a.userId < b.kind + b.userId ? -1 : 1));
  waiting = new Map();
  if (entries.length === 0) return;
  // Loaded only now: pages and short links count refusals too and should not wait for this.
  const [{ db }, { reportError }] = await Promise.all([import("@/lib/db"), import("@/lib/errors")]);
  const hour = new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000);
  try {
    const rows = await db().$queryRaw<Entry[]>`
      INSERT INTO "SecurityCount" ("hour", "kind", "userId", "count")
      SELECT ${hour}::timestamptz, * FROM unnest(
        ${entries.map((entry) => entry.kind)}::text[],
        ${entries.map((entry) => entry.userId)}::text[],
        ${entries.map((entry) => entry.count)}::int[]
      )
      ON CONFLICT ("hour", "kind", "userId") DO UPDATE SET "count" = "SecurityCount"."count" + EXCLUDED."count"
      RETURNING "kind", "userId", "count"`;
    for (const { kind, userId, count } of rows) {
      const added = entries.find((entry) => entry.kind === kind && entry.userId === userId)?.count ?? 0;
      const alarm = alarms[kind];
      // Only the save that passes the mark sees both sides of it, so this comes once an hour.
      if (alarm && count >= alarm && count - added < alarm) {
        const error = new Error(`More than ${alarm} in one hour: ${kind}. See /admin/security`);
        error.name = "UnusualActivity";
        await reportError("Security", error);
      }
    }
  } catch (error) {
    entries.forEach(add);
    await reportError("Security counts", error);
  }
}
