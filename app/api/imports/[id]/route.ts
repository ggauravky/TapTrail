import { z } from "zod";
import { db } from "@/lib/db";
import { csvRow } from "@/lib/export/csv";
import { shortUrl } from "@/lib/links/short-url";
import { allowed } from "@/lib/security/rate-limit";
import { spaceFor } from "@/lib/teams/space";

const refuse = (status: number, text: string) => new Response(text, { status, headers: { "Cache-Control": "private, no-store" } });

/** The result of an upload: every row of the file, with its link or its problem. */
export async function GET(_: Request, { params }: RouteContext<"/api/imports/[id]">) {
  const space = await spaceFor("view");
  if (!space) return refuse(401, "Sign in first.");
  const { id } = await params;
  const file = z.uuid().safeParse(id).success ? await db().import.findFirst({ where: { id, ownerId: space.id }, select: { rows: { orderBy: { line: "asc" } } } }) : null;
  if (!file) return refuse(404, "This upload does not exist.");
  if (!(await allowed("export", space.userId).catch(() => true))) return refuse(429, "That was a lot of downloads at once. Wait a minute, then try again.");
  const lines = file.rows.map((row) => csvRow([String(row.line), row.destination, row.code ?? row.alias, row.code && shortUrl(row.code), row.code ? "made" : row.problem ? "not made" : "waiting", row.problem]));
  return new Response(`\ufeff${csvRow(["row", "destination", "name", "short_url", "result", "problem"])}${lines.join("")}`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="taptrail-result.csv"', "Cache-Control": "private, no-store" },
  });
}
