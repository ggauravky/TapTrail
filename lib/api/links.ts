import "server-only";
import type { z } from "zod";
import { fail, fromIssues, fromRefusal, NOT_FOUND, ok, type Answer } from "@/lib/api/answers";
import type { Call } from "@/lib/api/gate";
import { onlyOnce } from "@/lib/api/repeat";
import { changeSchema, listSchema, newLinkSchema, statsSchema, type LinkChange } from "@/lib/api/schemas";
import { campaignStats, ownCampaign } from "@/lib/campaigns/queries";
import { db } from "@/lib/db";
import { updateCache } from "@/lib/links/cache";
import { changeLink, checkMove, type Change, type OwnLink } from "@/lib/links/change";
import { readDestination } from "@/lib/links/checks";
import { markDeleted } from "@/lib/links/delete";
import { makeLink, optionData } from "@/lib/links/make";
import { cleanTag, hasErrors, readOptions } from "@/lib/links/options";
import { getOwnLink } from "@/lib/links/queries";
import { shortUrl } from "@/lib/links/short-url";
import { linkState } from "@/lib/links/state";
import { listOwn, type Row } from "@/lib/mcp/links";
import { hashPassword } from "@/lib/security/password";
import { allowed } from "@/lib/security/rate-limit";
import { readStats, type Share, type Stats } from "@/lib/stats/queries";
import { Denied, hold, type Space } from "@/lib/teams/space";

/** Link, as the API shows it. Names here never change: programs of other people depend on them. */
export const toLink = (row: Row, now = new Date()) => ({
  id: row.id,
  name: row.code,
  short_url: shortUrl(row.code),
  destination: row.destination,
  state: linkState(row, now),
  clicks: row.totalClicks,
  tags: row.tags,
  expires_at: row.expiresAt?.toISOString() ?? null,
  click_limit: row.clickLimit,
  has_password: row.passwordHash !== null,
  campaign_id: row.campaignId,
  created_at: row.createdAt.toISOString(),
});

type Parsed<S extends z.ZodType> = { data: z.infer<S> } | { refused: Answer };
function read<S extends z.ZodType>(schema: S, value: unknown): Parsed<S> {
  const parsed = schema.safeParse(value);
  return parsed.success ? { data: parsed.data } : { refused: fromIssues(parsed.error) };
}
const readQuery = <S extends z.ZodType>(schema: S, query: URLSearchParams) => read(schema, Object.fromEntries(query));

const one = async (space: Space, id: string): Promise<Answer> => {
  const link = await getOwnLink(space.id, id);
  return link ? ok(toLink(link)) : fail("not_found", NOT_FOUND);
};

export async function listLinks({ token, query }: Call): Promise<Answer> {
  const asked = readQuery(listSchema, query);
  if ("refused" in asked) return asked.refused;
  const { limit, cursor, name, tag, campaign_id: campaignId } = asked.data;
  const page = await listOwn(token.space.id, limit, cursor, {
    ...(name !== undefined && { code: { equals: name.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" } }),
    ...(tag !== undefined && { tags: { has: cleanTag(tag) } }),
    ...(campaignId !== undefined && { campaignId }),
  });
  if (!page) return fail("invalid", "This cursor does not work. Start again without one.", "cursor");
  return ok({ data: page.rows.map((row) => toLink(row)), next_cursor: page.next });
}

export const readLink = ({ token }: Call, { id }: { id: string }) => one(token.space, id);

/** New links count together with those that AI assistants make. */
const LIMITS = ["createMinute", "createDay", "mcpDay"] as const;

export async function createLink({ token, request, json, text }: Call): Promise<Answer> {
  const asked = read(newLinkSchema, json);
  if ("refused" in asked) return asked.refused;
  const { destination, name = "", tags, expires_at: expiresAt, click_limit: clickLimit, password, campaign_id: campaignId } = asked.data;
  return onlyOnce(token.space.id, request.headers.get("idempotency-key"), text, async (requestKey) => {
    const made = await makeLink(
      token.space,
      { destination, alias: name, options: optionData({ tags, expiresAt, clickLimit, password }), requestKey, campaignId },
      { limits: LIMITS, once: true },
    );
    if ("refused" in made) return fromRefusal(made.refused, made.limit !== undefined);
    const link = await getOwnLink(token.space.id, made.id);
    if (!link) return fail("not_found", "This link was made and then deleted.");
    return { ...ok(toLink(link), 201), headers: { Location: `/api/v1/links/${made.id}` } };
  });
}

/** What is not named stays as it is. */
async function prepare(link: OwnLink, change: LinkChange): Promise<Change> {
  const data = optionData({
    tags: change.tags ?? link.tags,
    expiresAt: change.expires_at === undefined ? link.expiresAt?.toISOString() : change.expires_at,
    clickLimit: change.click_limit === undefined ? link.clickLimit : change.click_limit,
    password: change.password,
  });
  if (change.password === null) data.set("removePassword", "1");
  const { options, errors } = readOptions(data, new Date(), link);
  const { password, ...rest } = options;
  if (hasErrors(errors)) return { errors };
  if (change.campaign_id && !(await ownCampaign(link.ownerId, change.campaign_id))) return { errors: { campaign: "This campaign does not exist." } };

  let place: Extract<Awaited<ReturnType<typeof checkMove>>, { data: object }> | null = null;
  if (change.destination !== undefined) {
    if (link.image) return { errors: { destination: "This link shows an image, so its address cannot be changed." } };
    const destination = readDestination(change.destination);
    if (!destination.ok) return { errors: { destination: destination.error } };
    const checked = await checkMove(link, destination.value, null);
    if (!("data" in checked)) return checked;
    place = checked;
  }
  return {
    data: {
      ...rest,
      ...place?.data,
      campaignId: change.campaign_id,
      disabledAt: change.active === undefined ? undefined : change.active ? null : (link.disabledAt ?? new Date()),
      passwordHash: password ? await hashPassword(password) : password,
    },
    report: place?.report,
  };
}

export async function updateLink({ token, json }: Call, { id }: { id: string }): Promise<Answer> {
  const asked = read(changeSchema, json);
  if ("refused" in asked) return asked.refused;
  const { space } = token;
  if (!(await getOwnLink(space.id, id))) return fail("not_found", NOT_FOUND);
  const reply = await changeLink(space.userId, () => getOwnLink(space.id, id), (link) => prepare(link, asked.data), "", space);
  if (!reply.ok) return fromRefusal(reply);
  return fresh(space, id);
}

/** Past the copy that this request may have read before the change. */
async function fresh(space: Space, id: string): Promise<Answer> {
  const page = await listOwn(space.id, 1, undefined, { id });
  return page?.rows[0] ? ok(toLink(page.rows[0])) : fail("not_found", NOT_FOUND);
}

export async function deleteLink({ token }: Call, { id }: { id: string }): Promise<Answer> {
  const { space } = token;
  if (!(await getOwnLink(space.id, id))) return fail("not_found", NOT_FOUND);
  if (!(await allowed("change", space.userId))) return fail("too_many_requests", "That was a lot of changes at once. Wait a minute, then try again.", undefined, { "Retry-After": "60" });
  try {
    const codes = await db().$transaction(async (tx) => {
      await hold(tx, space);
      return markDeleted(tx, [id], space.userId, space.id);
    });
    await updateCache(codes, true);
    return { status: 204, body: null };
  } catch (error) {
    if (error instanceof Denied) return fail("forbidden", error.message);
    throw error;
  }
}

const shares = (list: Share[]) => list.map(({ label, clicks }) => ({ label, clicks }));
const toStats = (stats: Stats, days: number) => ({
  days,
  clicks: stats.clicks,
  clicks_before: stats.clicksBefore,
  /** People cannot be added up over days, so this is the average of days with clicks. */
  daily_visitors: Math.round(stats.visitorsPerDay * 10) / 10,
  bots: stats.bots,
  by_day: stats.series.map(({ day, clicks, visitors }) => ({ day, clicks, visitors })),
  countries: shares(stats.countries),
  devices: shares(stats.devices),
  browsers: shares(stats.browsers),
  systems: shares(stats.systems),
  sources: shares(stats.sources),
  referrers: shares(stats.referrers),
});

export async function linkStats({ token, query }: Call, { id }: { id: string }): Promise<Answer> {
  const asked = readQuery(statsSchema, query);
  if ("refused" in asked) return asked.refused;
  const link = await getOwnLink(token.space.id, id);
  if (!link) return fail("not_found", NOT_FOUND);
  return ok({ link_id: link.id, ...toStats(await readStats({ linkId: link.id }, asked.data.days), asked.data.days) });
}

const toCampaign = (row: { id: string; name: string; note: string | null; createdAt: Date }, links: number) => ({
  id: row.id, name: row.name, note: row.note, links, created_at: row.createdAt.toISOString(),
});

export async function listCampaigns({ token }: Call): Promise<Answer> {
  const rows = await db().campaign.findMany({
    where: { ownerId: token.space.id, removedAt: null },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, name: true, note: true, createdAt: true, _count: { select: { links: { where: { deletedAt: null } } } } },
  });
  return ok({ data: rows.map((row) => toCampaign(row, row._count.links)) });
}

export async function readCampaignStats({ token, query }: Call, { id }: { id: string }): Promise<Answer> {
  const asked = readQuery(statsSchema, query);
  if ("refused" in asked) return asked.refused;
  const campaign = await ownCampaign(token.space.id, id);
  if (!campaign) return fail("not_found", NOT_FOUND);
  return ok({ campaign_id: campaign.id, ...toStats(await campaignStats(token.space.id, id, asked.data.days), asked.data.days) });
}

export async function readMe({ token }: Call): Promise<Answer> {
  const { space } = token;
  return ok({
    owner: space.team ? { type: "team", id: space.team.id, name: space.team.name } : { type: "person" },
    key: { name: token.name, can_write: token.canWrite, expires_at: token.expiresAt?.toISOString() ?? null },
  });
}
