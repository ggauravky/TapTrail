import "server-only";
import { createHash } from "node:crypto";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { isBlockedDestination } from "@/lib/links/blocked-domains";
import { clearCacheLater, updateCache } from "@/lib/links/cache";
import { BLOCKED_PLACE, checkLookalike, checkThreat, readDestination } from "@/lib/links/checks";
import { note as noteRefusal } from "@/lib/security/events";
import { isPaused, PAUSED } from "@/lib/security/pauses";
import { checkAlias, isReserved } from "@/lib/links/code";
import { insertLink, OFFLINE, speedMessages } from "@/lib/links/create";
import { hostOf } from "@/lib/links/host";
import { ideasFor, numbered, toName, withRandomEnd } from "@/lib/links/names";
import { shortUrl } from "@/lib/links/short-url";
import { linkState } from "@/lib/links/state";
import { freeOf, linksTo, ownByName, toView, type Row } from "@/lib/mcp/links";
import { giveBack, takeAll, usedUp } from "@/lib/security/rate-limit";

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

const SENT_TWICE =
  "The same request made this link a moment ago, so there is no second one. If the user wants one more, suggest another name.";

type Same = Row & { deletedAt: Date | null };
const isOpen = (row: Same, now: Date) => !row.deletedAt && linkState(row, now) === "on";

/** The link to hand out again: one that works, and best one without any limits. */
function reusable(rows: Same[], now: Date): Same | undefined {
  const working = rows.filter((row) => isOpen(row, now));
  const plain = (row: Row) => !row.passwordHash && !row.expiresAt && row.clickLimit === null;
  return working.find(plain) ?? working[0];
}

type NewLink = Parameters<typeof insertLink>[0];

/** An idea is free to change, so this always ends with a link. `free` was true a moment ago. */
async function insertNear(link: NewLink, idea: string, free: string[]) {
  for (const name of free.filter((name) => !isReserved(name)).slice(0, 2)) {
    const made = await insertLink(link, name);
    if (made) return made;
  }
  return (await insertLink(link, withRandomEnd(idea))) ?? insertLink(link, null);
}

/** How long the same request for one more link counts as a retry of the first. */
const RETRY_MS = 2 * 60_000;

/**
 * The same request, sent twice at once, gets the same key, and the database takes
 * each key only once per owner. `last` is the newest link to this address so far:
 * once that changes, for example because it was deleted, a new link is possible.
 */
function keyFor(url: string, kind: string, last: string | undefined): string {
  const hash = createHash("sha256").update(JSON.stringify([url, kind, last ?? null])).digest("hex");
  return hash.slice(0, 32).replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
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

const LIMITS = ["createMinute", "createDay", "mcpDay"] as const;
const limitMessages = { ...speedMessages, mcpDay: DAY_LIMIT };

/** `turn` counts wishes for the same address in one message. */
async function shorten(userId: string, wish: Wish, turn: number): Promise<Result> {
  const fail = (problem: string): Result => ({ result: "failed", url: wish.url.slice(0, 200), problem });

  const destination = readDestination(wish.url);
  if (!destination.ok) return fail(destination.error);
  const url = destination.value;
  const exact = wish.exact_name === undefined ? null : checkAlias(wish.exact_name);
  if (exact && !exact.ok) {
    const close = toName(wish.exact_name ?? "");
    return fail(`The name does not work. ${exact.error}${close && !isReserved(close) ? ` Ask the user if "${close}" is fine.` : ""}`);
  }

  const idea = !exact && wish.suggested_name ? toName(wish.suggested_name) : null;
  const names = exact ? [exact.value.toLowerCase()] : idea ? [idea, ...numbered(idea)] : [];
  // Only reads, so these can run together. Nothing here uses up a limit.
  const [same, blocked, free, spent] = await Promise.all([
    exact ? [] : linksTo(userId, url),
    isBlockedDestination(url),
    names.length > 0 ? freeOf(names) : [],
    Promise.all(LIMITS.map((rule) => usedUp(rule, userId))),
  ]);

  const now = new Date();
  const kind = wish.new_link ? `new ${turn} ${idea ?? ""}` : "";
  let note: string | undefined;
  if (wish.new_link) {
    const again = same.find(
      (row, index) =>
        now.getTime() - row.createdAt.getTime() < RETRY_MS && row.requestKey === keyFor(url, kind, same[index + 1]?.id),
    );
    if (again && isOpen(again, now)) return { result: "already existed", ...toView(again, now), note: SENT_TWICE };
  } else {
    const found = reusable(same, now);
    if (found) return { result: "already existed", ...toView(found, now) };
    const old = same.find((row) => !row.deletedAt);
    if (old) {
      const { name, status } = toView(old, now);
      note = `Made a new link, because the old one "${name}" no longer opens (${status}).`;
    }
  }

  if (blocked) {
    noteRefusal("badAddress");
    return fail(BLOCKED_PLACE);
  }
  if (await isPaused("newLinks")) return fail(PAUSED.newLinks);
  const doubt = checkLookalike(hostOf(url), null);
  if (doubt) {
    // Only a person may say that a doubtful address is fine, and only on the website.
    const confirm = "confirmHost" in doubt && doubt.confirmHost;
    return fail(
      confirm
        ? `${confirm} looks like a copy of a well-known site. If the user is sure, they can make this link at ${new URL("/dashboard", env().NEXT_PUBLIC_APP_URL).href}`
        : (("errors" in doubt && doubt.errors?.destination) || OFFLINE),
    );
  }
  if (exact && free.length === 0) return taken(userId, exact.value, url);
  // Asked before Google, so nobody over a limit can use up our share of its checks.
  const over = LIMITS.find((_, index) => spent[index]);
  if (over) return fail(limitMessages[over]);

  // An address that Google lists still counts, or it could be tried without end.
  const [refused, listed] = await Promise.all([takeAll(LIMITS, userId), checkThreat(url)]);
  if (refused) return fail(limitMessages[refused]);
  if (listed) return fail(listed.errors?.destination ?? OFFLINE);

  // Every check is done. From here on, a use without a new link is given back.
  const link: NewLink = { ownerId: userId, destination: url, host: hostOf(url) };
  let made: Awaited<ReturnType<typeof insertLink>>;
  try {
    if (exact) made = await insertLink(link, exact.value);
    else {
      let last = same[0]?.id;
      for (let attempt = 0; ; attempt++) {
        link.requestKey = attempt < 5 ? keyFor(url, kind, last) : null;
        made = idea ? await insertNear(link, idea, free) : await insertLink(link, null);
        if (!made?.earlier) break;
        // The same request at the same moment made it, unless it was changed since then.
        const twin = (await linksTo(userId, url)).find((row) => row.id === made?.id);
        if (twin && isOpen(twin, now)) {
          await giveBack(LIMITS, userId);
          return { result: "already existed", ...toView(twin, now), ...(wish.new_link && { note: SENT_TWICE }) };
        }
        last = made.id;
      }
    }
  } catch (error) {
    await giveBack(LIMITS, userId);
    throw error;
  }
  if (!made) {
    await giveBack(LIMITS, userId);
    return exact ? taken(userId, exact.value, url) : fail(OFFLINE);
  }

  const notes = [note];
  if (idea && made.code !== idea) notes.unshift(`"${idea}" was not free, so the name is "${made.code}".`);
  // An earlier visit to this name may have cached "no such link".
  if (!exact && !idea) clearCacheLater(made.code);
  else if (!(await updateCache([made.code], false))) notes.push("It may take up to a minute until the link opens.");
  note = notes.filter(Boolean).join(" ");
  return { result: "created", name: made.code, short_url: shortUrl(made.code), destination: url, ...(note && { note }) };
}

/** Each wish gets its own result, so one bad address does not stop the others. */
export function shortenAll(userId: string, wishes: Wish[]): Promise<Result[]> {
  // The same address twice in one message runs one after the other and finds the first link.
  const before = new Map<string, { done: Promise<Result>; turn: number }>();
  return Promise.all(
    wishes.map((wish) => {
      const address = readDestination(wish.url);
      const key = address.ok ? address.value : wish.url;
      const last = before.get(key);
      const turn = last ? last.turn + 1 : 0;
      const run = () =>
        shorten(userId, wish, turn).catch(async (error: unknown): Promise<Result> => {
          await reportError("MCP shorten", error);
          return { result: "failed", url: wish.url.slice(0, 200), problem: OFFLINE };
        });
      const done = last ? last.done.then(run) : run();
      before.set(key, { done, turn });
      return done;
    }),
  );
}
