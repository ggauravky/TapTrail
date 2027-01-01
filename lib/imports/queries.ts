import "server-only";
import { io } from "next/cache";
import { db } from "@/lib/db";

export type Progress = {
  id: string;
  fileName: string;
  createdAt: string;
  state: "waiting" | "done" | "stopped";
  total: number;
  made: number;
  failed: number;
};
type Row = { id: string; fileName: string; createdAt: Date; finishedAt: Date | null; cancelledAt: Date | null; total: number; made: number; failed: number };

const read = (ownerId: string, id: string | null, limit: number) => db().$queryRaw<Row[]>`
  SELECT i."id", i."fileName", i."createdAt", i."finishedAt", i."cancelledAt", i."total",
    count(r."linkId")::int AS "made", count(r."problem")::int AS "failed"
  FROM (
    SELECT * FROM "Import"
    WHERE "ownerId" = ${ownerId} AND (${id}::uuid IS NULL OR "id" = ${id}::uuid)
    ORDER BY "createdAt" DESC LIMIT ${limit}::int
  ) i
  LEFT JOIN "ImportRow" r ON r."importId" = i."id"
  GROUP BY i."id", i."fileName", i."createdAt", i."finishedAt", i."cancelledAt", i."total"
  ORDER BY i."createdAt" DESC`;

const toProgress = ({ id, fileName, createdAt, finishedAt, cancelledAt, total, made, failed }: Row): Progress => ({
  id, fileName, createdAt: createdAt.toISOString(), state: cancelledAt ? "stopped" : finishedAt ? "done" : "waiting", total, made, failed,
});

export async function readProgress(ownerId: string, id: string): Promise<Progress | null> {
  await io(); // See lib/db.ts.
  const [row] = await read(ownerId, id, 1);
  return row ? toProgress(row) : null;
}
export async function recentImports(ownerId: string): Promise<Progress[]> {
  await io();
  return (await read(ownerId, null, 10)).map(toProgress);
}

export type Problem = { line: number; destination: string; problem: string };
export const importProblems = (importId: string): Promise<Problem[]> =>
  db().$queryRaw<Problem[]>`SELECT "line", "destination", "problem" FROM "ImportRow" WHERE "importId" = ${importId}::uuid AND "problem" IS NOT NULL ORDER BY "line"`;
