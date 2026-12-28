import "server-only";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { clearCache } from "@/lib/links/cache";
import { checkPlace, readDestination } from "@/lib/links/checks";
import { checkAlias, isReserved } from "@/lib/links/code";
import { checkSpeed, insertLink, OFFLINE } from "@/lib/links/create";
import { hostOf } from "@/lib/links/host";
import { ideasFor, numbered, toName, withRandomEnd } from "@/lib/links/names";
import { shortUrl } from "@/lib/links/short-url";
import { linkState } from "@/lib/links/state";
import { freeOf, linksTo, ownByName, toView, type Row } from "@/lib/mcp/links";
import { allowed } from "@/lib/security/rate-limit";

export type Wish = {
  url: string;
  /** The user chose it, so it is this or nothing. */
  exact_name?: string;
  /** The assistant's idea. The server may change it. */
  suggested_name?: string;
  new_link?: boolean;
};

type Result =
  | { result: "created"; name: string; short_url: string; destination: string; note?: string }
  | ({ result: "already existed"; note?: string } & ReturnType<typeof toView>)
  | { result: "failed"; url: string; problem: string; free_names?: string[] };

const DAY_LIMIT = "You reached today’s limit of 100 new links through assistants. You can make more on the website.";

/** The link to hand out again: one that works, and best one without any limits. */
function reusable(rows: Row[], now: Date): Row | undefined {
  const working = rows.filter((row) => linkState(row, now) === "on");
  const plain = (row: Row) => !row.passwordHash && !row.expiresAt && row.clickLimit === null;
  return working.find(plain) ?? working[0];
}

type NewLink = Parameters<typeof insertLink>[0];

/** An idea is free to change, so this always ends with a link. */
async function insertNear(link: NewLink, name: string) {
  const first = isReserved(name) ? null : await insertLink(link, name);
  if (first) return first;
  const [near] = await freeOf(numbered(name));
  // Null again only if someone took that name in the same moment.
  return (near && (await insertLink(link, near))) || (await insertLink(link, withRandomEnd(name))) || insertLink(link, null);
}

async function taken(userId: string, name: string, destination: string): Promise<Result> {
  const own = await ownByName(userId, name);
  if (own?.destination === destination) {
    return { result: "already existed", ...toView(own), note: "You already have this link with this name." };
  }
  const free = (await freeOf(ideasFor(name, new Date().getUTCFullYear()))).slice(0, 3);
  return {
    result: "failed",
    url: destination,
    problem: `The name "${name}" is taken${own ? " by another link of this user" : ""}. Ask the user to choose another one.`,
    free_names: free,
  };
}

async function shorten(userId: string, wish: Wish): Promise<Result> {
  const fail = (problem: string): Result => ({ result: "failed", url: wish.url.slice(0, 200), problem });

  const destination = readDestination(wish.url);
  if (!destination.ok) return fail(destination.error);
  const url = destination.value;
  const exact = wish.exact_name === undefined ? null : checkAlias(wish.exact_name);
  if (exact && !exact.ok) {
    const close = toName(wish.exact_name ?? "");
    return fail(`The name does not work. ${exact.error}${close && !isReserved(close) ? ` Ask the user if "${close}" is fine.` : ""}`);
  }

  let note: string | undefined;
  if (!exact && !wish.new_link) {
    const now = new Date();
    const same = await linksTo(userId, url);
    const found = reusable(same, now);
    if (found) return { result: "already existed", ...toView(found, now) };
    if (same.length > 0) {
      const old = toView(same[0], now);
      note = `Made a new link, because the old one "${old.name}" no longer opens (${old.status}).`;
    }
  }

  const [tooFast, today] = await Promise.all([checkSpeed(userId), allowed("mcpDay", userId)]);
  if (tooFast) return fail(tooFast.message ?? OFFLINE);
  if (!today) return fail(DAY_LIMIT);

  const doubt = await checkPlace(url, null);
  if (doubt) {
    // Only a person may say that a doubtful address is fine, and only on the website.
    const confirm = "confirmHost" in doubt && doubt.confirmHost;
    return fail(
      confirm
        ? `${confirm} looks like a copy of a well-known site. If the user is sure, they can make this link at ${new URL("/dashboard", env().NEXT_PUBLIC_APP_URL).href}`
        : (("errors" in doubt && doubt.errors?.destination) || OFFLINE),
    );
  }

  const link: NewLink = { ownerId: userId, destination: url, host: hostOf(url) };
  const idea = !exact && wish.suggested_name ? toName(wish.suggested_name) : null;
  const made = exact ? await insertLink(link, exact.value) : idea ? await insertNear(link, idea) : await insertLink(link, null);
  if (!made) return exact ? taken(userId, exact.value, url) : fail(OFFLINE);

  // An earlier visit to this name may have cached "no such link".
  await clearCache(made.code);
  if (idea && made.code !== idea) note = [`"${idea}" was not free, so the name is "${made.code}".`, note].filter(Boolean).join(" ");
  return { result: "created", name: made.code, short_url: shortUrl(made.code), destination: url, ...(note && { note }) };
}

/** Each wish gets its own result, so one bad address does not stop the others. */
export function shortenAll(userId: string, wishes: Wish[]): Promise<Result[]> {
  // The same address twice in one message runs one after the other and finds the first link.
  const before = new Map<string, Promise<Result>>();
  return Promise.all(
    wishes.map((wish) => {
      const run = () =>
        shorten(userId, wish).catch(async (error: unknown): Promise<Result> => {
          await reportError("MCP shorten", error);
          return { result: "failed", url: wish.url.slice(0, 200), problem: OFFLINE };
        });
      const address = readDestination(wish.url);
      const key = address.ok ? address.value : wish.url;
      const turn = before.get(key)?.then(run) ?? run();
      before.set(key, turn);
      return turn;
    }),
  );
}
