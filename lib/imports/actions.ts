"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ownCampaign } from "@/lib/campaigns/queries";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { DOUBTFUL, findProblems, rowsSchema, wishOf } from "@/lib/imports/check";
import { BATCH, FILE_NAME_MAX } from "@/lib/imports/limits";
import type { FileRow } from "@/lib/imports/parse";
import { readProgress, type Progress } from "@/lib/imports/queries";
import { checkAccount, touchUser } from "@/lib/links/create";
import { readInstant } from "@/lib/links/expiry";
import { makeLink } from "@/lib/links/make";
import { isPaused, PAUSED } from "@/lib/security/pauses";
import { allowed, giveBack } from "@/lib/security/rate-limit";
import { actingSpace, Denied, hold, type Space } from "@/lib/teams/space";

type Refused = { message: string };
const UNREADABLE = "TapTrail could not read these rows. Choose the file again.";
const TOO_FAST = "That was a lot at once. Wait a minute, then go on.";
const FAILED = "TapTrail cannot save right now. Try again in a moment.";
const GONE = "This upload no longer exists, or it belongs to another team.";

async function enter(shown?: string): Promise<Space | Refused> {
  const space = await actingSpace("edit", shown);
  if ("refused" in space) return { message: space.refused };
  if (await isPaused("uploads")) return { message: PAUSED.uploads };
  if (!(await allowed("importBatch", space.userId))) return { message: TOO_FAST };
  return space;
}

/** Saves nothing. */
export async function checkRows(sent: FileRow[], shown: string): Promise<{ problems: [line: number, problem: string][] } | Refused> {
  try {
    const space = await enter(shown);
    if ("message" in space) return space;
    const rows = rowsSchema.safeParse(sent);
    if (!rows.success) return { message: UNREADABLE };
    return { problems: [...(await findProblems(rows.data))] };
  } catch (error) {
    await reportError("Check upload", error);
    return { message: FAILED };
  }
}

const startSchema = z.object({ requestKey: z.uuid(), fileName: z.string().transform((name) => name.replace(/[\p{Cc}\p{Cs}]/gu, "").trim().slice(0, FILE_NAME_MAX) || "links.csv"), campaignId: z.uuid().nullable(), rows: rowsSchema });

/** Keeps the rows, also those with a problem, so the result file has every row. Links come from runBatch(). */
export async function startImport(sent: { requestKey: string; fileName: string; campaignId: string | null; rows: FileRow[] }, shown: string): Promise<{ id: string } | Refused> {
  try {
    const space = await enter(shown);
    if ("message" in space) return space;
    const wish = startSchema.safeParse(sent);
    if (!wish.success) return { message: UNREADABLE };
    const { requestKey, fileName, campaignId, rows } = wish.data;
    const before = () => db().import.findUnique({ where: { ownerId_requestKey: { ownerId: space.id, requestKey } }, select: { id: true } });
    const found = await before();
    if (found) return found;
    const refused = await checkAccount(space);
    if (refused) return { message: refused.message ?? FAILED };
    if (campaignId && !(await ownCampaign(space.id, campaignId))) return { message: "This campaign no longer exists. Choose another one." };
    const problems = await findProblems(rows);
    if (problems.size === rows.length) return { message: "Every row has a problem, so there is nothing to make." };
    await touchUser(space.id);
    const now = new Date();
    try {
      const { id } = await db().$transaction(async (tx) => {
        await hold(tx, space);
        return tx.import.create({
          data: {
            ownerId: space.id, madeBy: space.userId, fileName, campaignId, requestKey, total: rows.length,
            rows: {
              createMany: {
                data: rows.map((row) => {
                  const problem = problems.get(row.line);
                                    const limit = /^\d{1,9}$/.test(row.limit) ? Number(row.limit) : null;
                  return {
                    line: row.line,
                    destination: cut(row.destination, 2048),
                    alias: cut(row.name, 50) || null,
                    tags: problem ? row.tags.slice(0, 10).map((tag) => cut(tag, 30)) : row.tags,
                    expiresAt: readInstant(row.expires),
                    clickLimit: limit,
                    ...(problem && { problem: cut(problem, 300), doneAt: now }),
                  };
                }),
              },
            },
          },
          select: { id: true },
        });
      });
      return { id };
    } catch (error) {
      // The same form was sent twice at the same moment.
      const twin = await before();
      if (twin) return twin;
      throw error;
    }
  } catch (error) {
    if (error instanceof Denied) return { message: error.message };
    await reportError("Start upload", error);
    return { message: FAILED };
  }
}

/** Postgres refuses zero bytes and half emojis. */
const cut = (text: string, max: number) => text.slice(0, max).replace(/[\0\p{Cs}]/gu, "");

/** One number for each row, so a row never becomes two links, whoever sends the step again. */
const rowKey = (importId: string, line: number) =>
  createHash("sha256").update(`${importId}:${line}`).digest("hex").slice(0, 32).replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");

const LIMITS = ["importDay"] as const;
/** Rows at the same moment. */
const SIDE_BY_SIDE = 5;

/** Makes the next links. `message` says why it stopped; what is left waits and can go on later. */
export async function runBatch(id: string): Promise<{ progress: Progress; message?: string } | Refused> {
  try {
    const space = await enter();
    if ("message" in space) return space;
    if (!z.uuid().safeParse(id).success) return { message: GONE };
    const file = await db().import.findFirst({ where: { id, ownerId: space.id }, select: { campaignId: true, cancelledAt: true, finishedAt: true } });
    if (!file) return { message: GONE };
    let message: string | undefined;
    if (!file.cancelledAt && !file.finishedAt) {
      const rows = await db().importRow.findMany({ where: { importId: id, doneAt: null }, orderBy: { line: "asc" }, take: BATCH });
      // Taken away since the upload began: its links stay without one.
      const campaignId = file.campaignId && (await ownCampaign(space.id, file.campaignId)) ? file.campaignId : null;
      const waiting = [...rows];
      await Promise.all(
        Array.from({ length: SIDE_BY_SIDE }, async () => {
          for (let row = waiting.shift(); row && !message; row = waiting.shift()) {
            const made = await makeLink(
              space,
              {
                ...wishOf({ line: row.line, destination: row.destination, name: row.alias ?? "", tags: row.tags, expires: row.expiresAt?.toISOString() ?? "", limit: row.clickLimit === null ? "" : String(row.clickLimit) }),
                requestKey: rowKey(id, row.line),
                campaignId,
              },
              { limits: LIMITS, once: true },
            );
            const where = { importId: id, line: row.line, doneAt: null };
            if (!("refused" in made)) {
              await db().importRow.updateMany({ where, data: { linkId: made.id, code: made.code, doneAt: new Date() } });
              continue;
            }
            const problem = made.refused.confirmHost ? DOUBTFUL(made.refused.confirmHost) : Object.values(made.refused.errors ?? {}).find(Boolean);
            if (!problem) {
              // Not about this row: a limit, a pause or a failure. It waits.
              message ??= made.refused.message ?? FAILED;
              return;
            }
            await giveBack(LIMITS, space.userId);
            await db().importRow.updateMany({ where, data: { problem: cut(problem, 300), doneAt: new Date() } });
          }
        }),
      );
      await db().$executeRaw`
        UPDATE "Import" SET "finishedAt" = now()
        WHERE "id" = ${id}::uuid AND "finishedAt" IS NULL
          AND NOT EXISTS (SELECT 1 FROM "ImportRow" WHERE "importId" = ${id}::uuid AND "doneAt" IS NULL)`;
    }
    const progress = await readProgress(space.id, id);
    if (!progress) return { message: GONE };
    if (progress.state !== "waiting") revalidatePath("/dashboard", "layout");
    return { progress, message };
  } catch (error) {
    await reportError("Run upload", error);
    return { message: FAILED };
  }
}

/** Links that were made stay. */
export async function cancelImport(id: string): Promise<{ progress: Progress } | Refused> {
  try {
    const space = await actingSpace("edit");
    if ("refused" in space) return { message: space.refused };
    if (!z.uuid().safeParse(id).success) return { message: GONE };
    await db().import.updateMany({ where: { id, ownerId: space.id, finishedAt: null, cancelledAt: null }, data: { cancelledAt: new Date() } });
    revalidatePath("/dashboard/links/import");
    const progress = await readProgress(space.id, id);
    return progress ? { progress } : { message: GONE };
  } catch (error) {
    await reportError("Stop upload", error);
    return { message: FAILED };
  }
}
