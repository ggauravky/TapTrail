import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { ROWS_MAX } from "@/lib/imports/limits";
import type { FileRow } from "@/lib/imports/parse";
import { BLOCKED_PLACE, checkLookalike } from "@/lib/links/checks";
import { TAKEN } from "@/lib/links/create";
import { readInstant } from "@/lib/links/expiry";
import { domainsAbove, hostOf } from "@/lib/links/host";
import { optionData, readWish } from "@/lib/links/make";

const text = (max: number) => z.string().max(max);
export const rowsSchema = z
  .array(
    z.strictObject({
      line: z.int().min(1).max(10_000_000),
      destination: text(600_000),
      name: text(600_000),
      tags: z.array(text(600_000)).max(1000),
      expires: text(600_000),
      limit: text(600_000),
    }) satisfies z.ZodType<FileRow>,
  )
  .min(1)
  .max(ROWS_MAX)
  .refine((rows) => new Set(rows.map(({ line }) => line)).size === rows.length);

export const wishOf = (row: FileRow) => ({
  destination: row.destination,
  alias: row.name,
  options: optionData({ tags: row.tags, expiresAt: row.expires, clickLimit: row.limit }),
});
export const DOUBTFUL = (host: string) => `${host} looks like a copy of a well-known site. If you are sure, make this link by hand, where you can confirm it.`;
const TIME = 'Write the end as "2027-05-01 18:00". Excel may have changed how it looks.';

/** What is wrong with each row, by line. Only Google's list of dangerous sites is asked later, when links are made. */
export async function findProblems(rows: FileRow[]): Promise<Map<number, string>> {
  const now = new Date();
  const problems = new Map<number, string>();
  const good: { line: number; host: string; name: string | null }[] = [];
  const names = new Map<string, number>();
  const whole = new Map<string, number>();
  for (const row of rows) {
    const same = JSON.stringify([row.destination, row.name.toLowerCase(), row.tags, row.expires, row.limit]);
    const earlier = whole.get(same);
    if (earlier !== undefined) {
      problems.set(row.line, `The same as row ${earlier}.`);
      continue;
    }
    whole.set(same, row.line);
    const read = readWish(wishOf(row), now);
    if ("errors" in read) {
      const { destination, alias, ...others } = read.errors ?? {};
      const unreadable = row.expires !== "" && !readInstant(row.expires);
      problems.set(row.line, destination ?? alias ?? (unreadable ? TIME : Object.values(others).find(Boolean)) ?? "This row does not work.");
      continue;
    }
    const taken = read.alias && names.get(read.alias.toLowerCase());
    if (taken) {
      problems.set(row.line, `Row ${taken} has the same name.`);
      continue;
    }
    if (read.alias) names.set(read.alias.toLowerCase(), row.line);
    good.push({ line: row.line, host: hostOf(read.destination), name: read.alias });
  }

  const above = new Map(good.map(({ host }) => [host, domainsAbove(host)]));
  const [blocked, taken] = await Promise.all([
    db().blockedDomain.findMany({ where: { domain: { in: [...new Set([...above.values()].flat())] } }, select: { domain: true } }),
    names.size > 0 ? db().$queryRaw<{ code: string }[]>`SELECT lower("code") AS "code" FROM "Link" WHERE lower("code") = ANY(${[...names.keys()]}::text[])` : [],
  ]);
  const badDomains = new Set(blocked.map(({ domain }) => domain));
  const takenNames = new Set(taken.map(({ code }) => code));
  for (const { line, host, name } of good) {
    const doubt = checkLookalike(host, null);
    if (above.get(host)?.some((domain) => badDomains.has(domain))) problems.set(line, BLOCKED_PLACE);
    else if (doubt && !("report" in doubt)) problems.set(line, doubt.confirmHost ? DOUBTFUL(doubt.confirmHost) : (doubt.errors?.destination ?? BLOCKED_PLACE));
    else if (name && takenNames.has(name.toLowerCase())) problems.set(line, TAKEN);
  }
  return problems;
}
