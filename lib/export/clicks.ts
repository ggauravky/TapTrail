import "server-only";
import { db } from "@/lib/db";
import { csvRow } from "@/lib/export/csv";
import { sourceName } from "@/lib/links/source";
import { shortUrl } from "@/lib/links/short-url";
import { regionName } from "@/lib/stats/regions";

const PAGE = 2000;
const LINK = ["Short link", "Leads to", "Tags"];
const CLICK_HEADER = ["Time (UTC)", ...LINK, "Source", "Where from", "Country", "Device", "Browser", "Operating system", "Region (approximate)", "Possibly automated"];
const DAY_HEADER = ["Day (UTC)", ...LINK, "Clicks", "Daily unique visitors", "Bot visits", "Left out"];
const devices = { DESKTOP: "Desktop", MOBILE: "Phone", TABLET: "Tablet", OTHER: "Other" };

type Period = { start: Date; until: Date };

/** The mark at the start tells Excel that the file is UTF-8. */
const firstRow = (names: string[]) => `\ufeff${csvRow(names)}`;

/** Links with something in the period. The owner is part of the query. */
async function linksIn(ownerId: string, linkId: string | null, { start, until }: Period) {
  const links = await db().link.findMany({
    where: {
      ownerId,
      deletedAt: null,
      ...(linkId && { id: linkId }),
      days: { some: { day: { gte: start, lt: until } } },
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, code: true, destination: true, tags: true },
  });
  return links.map(({ id, code, destination, tags }) => ({ id, same: [shortUrl(code), destination, tags.join(", ")] }));
}

/** One row per link and day, with the same totals as the dashboard. */
export async function* dayRows(ownerId: string, linkId: string | null, period: Period): AsyncGenerator<string> {
  yield firstRow(DAY_HEADER);
  for (const { id, same } of await linksIn(ownerId, linkId, period)) {
    const days = await db().dailyStat.findMany({
      where: { linkId: id, day: { gte: period.start, lt: period.until } },
      orderBy: { day: "asc" },
    });
    yield days
      .map((row) =>
        csvRow([
          row.day.toISOString().slice(0, 10),
          ...same,
          ...[row.clicks, row.visitors, row.bots, row.skipped].map(String),
        ]),
      )
      .join("");
  }
}

/**
 * One row per counted click, link by link, oldest first. Read in pages, so a
 * long period never has to fit in memory.
 */
export async function* clickRows(ownerId: string, linkId: string | null, period: Period): AsyncGenerator<string> {
  const { start, until } = period;
  yield firstRow(CLICK_HEADER);

  for (const { id, same } of await linksIn(ownerId, linkId, period)) {
    let last: { id: bigint; clickedAt: Date } | undefined;
    do {
      const page = await db().click.findMany({
        where: {
          linkId: id,
          trafficType: "HUMAN",
          clickedAt: { gte: last?.clickedAt ?? start, lt: until },
          ...(last && {
            OR: [{ clickedAt: { gt: last.clickedAt } }, { clickedAt: last.clickedAt, id: { gt: last.id } }],
          }),
        },
        orderBy: [{ clickedAt: "asc" }, { id: "asc" }],
        take: PAGE,
        select: { id: true, clickedAt: true, country: true, region: true, device: true, browser: true, os: true, referrerHost: true, source: true, automated: true },
      });
      if (page.length > 0) {
        yield page
          .map((click) =>
            csvRow([
              click.clickedAt.toISOString().slice(0, 19).replace("T", " "),
              ...same,
              sourceName(click.source),
              click.referrerHost,
              click.country ?? "Unknown",
              devices[click.device],
              click.browser,
              click.os,
              click.country ? regionName(click.country, click.region) : "Unknown",
              click.automated ? "Yes" : "No",
            ]),
          )
          .join("");
      }
      last = page.length === PAGE ? page[PAGE - 1] : undefined;
    } while (last);
  }
}
