import "server-only";
import { db } from "@/lib/db";
import { csvRow } from "@/lib/export/csv";
import { sourceName } from "@/lib/links/source";
import { shortUrl } from "@/lib/links/short-url";

const PAGE = 2000;
const HEADER = ["Time (UTC)", "Short link", "Leads to", "Tags", "Source", "Where from", "Country", "Device", "Browser", "Operating system"];
const devices = { DESKTOP: "Desktop", MOBILE: "Phone", TABLET: "Tablet", OTHER: "Other" };

/**
 * One row per counted click, link by link, oldest first. Read in pages, so a
 * long period never has to fit in memory. The owner is part of the first query.
 */
export async function* clickRows(
  ownerId: string,
  linkId: string | null,
  { start, until }: { start: Date; until: Date },
): AsyncGenerator<string> {
  // The mark at the start tells Excel that the file is UTF-8.
  yield `\ufeff${csvRow(HEADER)}`;

  const links = await db().link.findMany({
    where: {
      ownerId,
      ...(linkId && { id: linkId }),
      days: { some: { day: { gte: start, lt: until } } },
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, code: true, destination: true, tags: true },
  });

  for (const link of links) {
    const same = [shortUrl(link.code), link.destination, link.tags.join(", ")];
    let last: { id: bigint; clickedAt: Date } | undefined;
    do {
      const page = await db().click.findMany({
        where: {
          linkId: link.id,
          trafficType: "HUMAN",
          clickedAt: { gte: last?.clickedAt ?? start, lt: until },
          ...(last && {
            OR: [{ clickedAt: { gt: last.clickedAt } }, { clickedAt: last.clickedAt, id: { gt: last.id } }],
          }),
        },
        orderBy: [{ clickedAt: "asc" }, { id: "asc" }],
        take: PAGE,
        select: { id: true, clickedAt: true, country: true, device: true, browser: true, os: true, referrerHost: true, source: true },
      });
      if (page.length > 0) {
        yield page
          .map((click) =>
            csvRow([
              click.clickedAt.toISOString().slice(0, 19).replace("T", " "),
              ...same,
              sourceName(click.source),
              click.referrerHost,
              click.country,
              devices[click.device],
              click.browser,
              click.os,
            ]),
          )
          .join("");
      }
      last = page.length === PAGE ? page[PAGE - 1] : undefined;
    } while (last);
  }
}
