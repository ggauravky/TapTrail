import "server-only";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { reportError } from "@/lib/errors";
import { changeLink } from "@/lib/links/change";
import { OFFLINE } from "@/lib/links/create";
import { listOwn, ownByName, searchOwn, toView } from "@/lib/mcp/links";
import { needs } from "@/lib/mcp/scopes";
import type { ToolName } from "@/lib/mcp/tool-names";
import { shortenAll } from "@/lib/mcp/shorten";
import { qrPng } from "@/lib/qr/plain";
import { readDays } from "@/lib/stats/queries";
import { RANGES } from "@/lib/stats/series";

/** The part of a tool's context that says whose key was used. */
type Context = { http?: { authInfo?: { clientId: string; scopes: string[] } } };
type Image = { type: "image"; data: string; mimeType: string };
type Reply = { content: ({ type: "text"; text: string } | Image)[]; isError?: boolean };

const say = (value: unknown, ...images: Image[]): Reply => ({ content: [...images, { type: "text", text: JSON.stringify(value) }] });
const problem = (text: string): Reply => ({ content: [{ type: "text", text }], isError: true });
const NOT_FOUND = "This user has no link with that name. Call find_links to look for it, or ask the user which link they mean.";

/** Checks the permission. And without this, the library would show the text of an unexpected error to the assistant. */
const safely =
  <Input>(name: ToolName, run: (userId: string, input: Input) => Promise<Reply>) =>
  async (input: Input, context: Context): Promise<Reply> => {
    try {
      const who = context.http?.authInfo;
      if (!who?.clientId) throw new Error("A tool ran without an account");
      // The gate already refuses this. Checked here too, where no odd request can get around it.
      if (!who.scopes.includes(needs[name])) return problem("The user did not allow this app to do that.");
      return await run(who.clientId, input);
    } catch (error) {
      await reportError("MCP tool", error);
      return problem("Something went wrong at TapTrail. Try again in a moment.");
    }
  };

const link = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .describe('Name or short address of one of the user\'s links, for example "portfolio".');

const reading = { readOnlyHint: true, openWorldHint: false };

const wish = z.strictObject({
  url: z.string().trim().min(1).max(4000).describe("The address exactly as the user gave it. Never invented or guessed."),
  exact_name: z.string().max(100).optional().describe("Only a name the user chose. Used exactly, or the call reports that it is taken."),
  suggested_name: z
    .string()
    .max(100)
    .optional()
    .describe(
      "Your own short, readable idea, when the user said what the link is or the address itself names it: recipe-app for github.com/ann/recipe-app. No private details, because anyone can see it. If it is taken, TapTrail picks a close free one.",
    ),
  new_link: z.boolean().optional().describe("True only if the user asks for another new link to an address they already shortened."),
});

async function setActive(userId: string, name: string, active: boolean): Promise<Reply> {
  const found = await ownByName(userId, name);
  if (!found) return problem(NOT_FOUND);
  const word = active ? "on" : "off";
  if ((found.disabledAt === null) === active && !found.blockedAt) {
    return say({ done: `Nothing changed: the link was already turned ${word}.`, link: toView(found) });
  }
  const disabledAt = active ? null : new Date();
  const reply = await changeLink(userId, async () => found, () => ({ data: { disabledAt } }), `The link is turned ${word}.`);
  if (!reply.ok) return problem(reply.message ?? OFFLINE);
  const now = toView({ ...found, disabledAt });
  const stillClosed = active && now.status !== "on" ? ` It still does not open: ${now.status}. The user can change that on the website.` : "";
  return say({ done: `${reply.message}${stillClosed}`, link: now });
}

/** Listed in the same order every time, so apps can keep the list. */
export function addTools(server: McpServer): void {
  server.registerTool(
    "shorten_link",
    {
      title: "Shorten links",
      description:
        "Makes short links for one to ten addresses that the user gave. Look at each address for a readable title or project name to use as suggested_name. Without a name, the link gets a random code. An address the user already shortened gives back that link, unless new_link is true. Reports a result for each address.",
      inputSchema: z.strictObject({ links: z.array(wish).min(1).max(10) }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    safely("shorten_link", async (userId, { links }) => {
      const results = await shortenAll(userId, links);
      return { ...say({ results }), isError: results.every(({ result }) => result === "failed") };
    }),
  );

  server.registerTool(
    "find_links",
    {
      title: "Find links",
      description:
        "Searches the user's own links by name, address, tag or image title. Use it when the user mentions a link without its address, such as \"my portfolio\". Every word must match, so send only the telling words.",
      inputSchema: z.strictObject({ query: z.string().trim().min(1).max(200).describe('Words to look for, such as "portfolio".') }),
      annotations: reading,
    },
    safely("find_links", async (userId, { query }) => {
      const { match, rows, more } = await searchOwn(userId, query);
      const next = {
        none: "Nothing found. Ask the user for the address. Search again only if they used a word that has another common spelling or name.",
        one: "This is the link.",
        several: "Not clear. Ask the user which one they mean, or for the address.",
      }[match];
      return say({ match, next, links: rows.map((row) => toView(row)), ...(more && { more: "There are more. Search with another word to narrow it down." }) });
    }),
  );

  server.registerTool(
    "list_links",
    {
      title: "List links",
      description: "Lists the user's links, newest first. To look for one link, use find_links.",
      inputSchema: z.strictObject({
        limit: z.int().min(1).max(25).default(10),
        cursor: z.string().max(200).optional().describe("next_cursor from the page before."),
      }),
      annotations: reading,
    },
    safely("list_links", async (userId, { limit, cursor }) => {
      const page = await listOwn(userId, limit, cursor);
      if (!page) return problem("This cursor is not valid. Call list_links again without a cursor.");
      return say({ links: page.rows.map((row) => toView(row)), ...(page.next && { next_cursor: page.next }) });
    }),
  );

  server.registerTool(
    "get_link_stats",
    {
      title: "Get link statistics",
      description: "Shows how often one of the user's links was clicked in the last 7, 30 or 90 days, compared with the period before. Bots are not counted as clicks.",
      inputSchema: z.strictObject({ link, days: z.union(RANGES.map((days) => z.literal(days))).default(30) }),
      annotations: reading,
    },
    safely("get_link_stats", async (userId, { link: name, days }) => {
      const found = await ownByName(userId, name);
      if (!found) return problem(NOT_FOUND);
      const stats = await readDays({ linkId: found.id }, days);
      return say({
        link: toView(found),
        days,
        clicks: stats.clicks,
        clicks_in_period_before: stats.clicksBefore,
        visitors_per_day_with_clicks: Math.round(stats.visitorsPerDay * 10) / 10,
        bot_visits: stats.bots,
        clicks_by_day: Object.fromEntries(stats.series.filter((day) => day.clicks > 0).map((day) => [day.day, day.clicks])),
        note: "Days are in UTC. Days without clicks are left out.",
      });
    }),
  );

  server.registerTool(
    "get_qr_code",
    {
      title: "Get QR code",
      description: "Returns a black and white QR code for one of the user's links as a PNG image, 1024 pixels wide. Scans are counted apart from clicks.",
      inputSchema: z.strictObject({ link }),
      annotations: reading,
    },
    safely("get_qr_code", async (userId, { link: name }) => {
      const found = await ownByName(userId, name);
      if (!found) return problem(NOT_FOUND);
      const view = toView(found);
      const image: Image = { type: "image", data: (await qrPng(found.code)).toString("base64"), mimeType: "image/png" };
      const warning = view.status === "on" ? undefined : `The code opens nothing right now, because the link is not on (${view.status}).`;
      return say({ link: view, ...(warning && { warning }), note: "Colours, logos and other formats are on the TapTrail website." }, image);
    }),
  );

  server.registerTool(
    "turn_link_off",
    {
      title: "Turn a link off",
      description:
        "Stops one of the user's links for every visitor, also when printed as a QR code. Use it only when the user clearly asked to turn off this link. turn_link_on undoes it, and nothing is deleted.",
      inputSchema: z.strictObject({ link }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    safely("turn_link_off", (userId, { link: name }) => setActive(userId, name, false)),
  );

  server.registerTool(
    "turn_link_on",
    {
      title: "Turn a link on",
      description: "Makes a link that was turned off open again for visitors. Use it when the user asks for it.",
      inputSchema: z.strictObject({ link }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    safely("turn_link_on", (userId, { link: name }) => setActive(userId, name, true)),
  );
}
