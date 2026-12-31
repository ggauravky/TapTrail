import { randomUUID } from "node:crypto";
import { unstable_rethrow } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { clientOf, placeOf, referrerHostOf, trafficType } from "@/lib/clicks/classify";
import { claimClick, countedVisit, recordClick, type ClickInput } from "@/lib/clicks/record";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { imageIdOf, passCookie } from "@/lib/images/pass";
import { isCodeShape, isReserved } from "@/lib/links/code";
import { findLink } from "@/lib/links/find-link";
import { SOURCE_PARAM, toSource } from "@/lib/links/source";
import { linkState } from "@/lib/links/state";
import { visitorPage, type VisitorForm } from "@/lib/links/visitor-page";
import { readForm } from "@/lib/security/body";
import { note } from "@/lib/security/events";
import { flooding, slowDown } from "@/lib/security/flood";
import { clientNetwork, networkOf } from "@/lib/security/network";
import { passwordMatches } from "@/lib/security/password";
import { allowed, forget, usedUp } from "@/lib/security/rate-limit";
import { clientIp, utcDay, visitorHash } from "@/lib/security/visitor";

/**
 * On every reply. Search engines may show the address of a temporary redirect
 * itself, and a short link belongs to its owner, not in search results.
 */
const COMMON = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };
/** Pressing a button twice within this time is one visit. */
const SAME_VISIT_MS = 60_000;
/** The form holds a password and two short values. */
const FORM_BYTES = 16 * 1024;

function page(status: number, title: string, text: string, form?: VisitorForm): Response {
  return new Response(visitorPage(title, text, form), {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      ...COMMON,
      ...(status === 429 && { "Retry-After": form ? "600" : "60" }),
    },
  });
}

const missing = () =>
  page(404, "This trail ends here", "The address may be mistyped, or the link was turned off.");
const expired = () =>
  page(410, "This link has expired", "Its owner set a date for it to stop working. Ask them for a new link.");
const full = () =>
  page(410, "This link is used up", "It reached the number of visits its owner allowed. Ask them for a new link.");
const tooMany = () => page(429, "Too many tries", "Wait a minute, then open the link again.");
const broken = () => page(503, "That did not work", "TapTrail could not open this link. Try again in a moment.");
/**
 * Browsers throw away a preload that fails and ask again when the link is opened.
 * A preload that gets the address is reused instead, and the real visit is lost.
 */
const noPreload = () => page(503, "Open the link again", "Your browser asked for it ahead of time.");

/** 303 after a form, so the browser follows with a GET and leaves the password behind. */
const leadTo = (url: string, status: 302 | 303) =>
  new Response(null, { status, headers: { Location: url, ...COMMON } });

/**
 * For links with a password or click limit, once the visitor has passed. A picture
 * also needs a pass, and its page must be on this same address to get the cookie.
 */
function letThrough(url: string, status: 302 | 303, passwordHash: string | null, at: Date): Response {
  const { NEXT_PUBLIC_APP_URL, VISITOR_HASH_SECRET } = env();
  const imageId = imageIdOf(url, NEXT_PUBLIC_APP_URL);
  if (!imageId) return leadTo(url, status);
  const reply = leadTo(`/i/${imageId}`, status);
  reply.headers.append("Set-Cookie", passCookie(VISITOR_HASH_SECRET, { imageId, passwordHash }, at));
  return reply;
}

function askPassword({ referrerHost: from, visitId }: ClickInput, error?: string, status = error ? 403 : 200) {
  return page(status, "This link is locked", "Enter the password you were given for it.", {
    password: true,
    button: "Open link",
    error,
    from,
    visitId,
  });
}

function visit(request: Request, linkId: string, at: Date): ClickInput {
  const { headers, method, url } = request;
  return {
    visitId: randomUUID(),
    linkId,
    at,
    traffic: trafficType(method, headers),
    ...clientOf(headers),
    ...placeOf(headers),
    referrerHost: referrerHostOf(headers, env().NEXT_PUBLIC_APP_URL),
    source: toSource(new URL(url).searchParams.get(SOURCE_PARAM)),
    ip: clientIp(headers),
    agent: headers.get("user-agent")?.slice(0, 512) ?? "",
  };
}

function recordLater(click: ClickInput) {
  after(() => recordClick(click).catch((error: unknown) => reportError("Click not recorded", error)));
}

/** Finds the link behind a code, or the page that says why there is none. */
async function lookUp(request: Request, code: string, at: Date) {
  if (!isCodeShape(code) || isReserved(code)) return missing();
  const link = await findLink(code, () =>
    visitorHash(env().VISITOR_HASH_SECRET, {
      scope: "miss",
      day: utcDay(at),
      ip: clientNetwork(request.headers),
      agent: "",
    }),
  );
  if ("limited" in link) return tooMany();
  if ("missing" in link) return missing();
  return link;
}

/** Reads a guarded link from the database, never from the cache. */
async function readRules(id: string, at: Date, { evenFull = false } = {}) {
  const row = await db().link.findUnique({
    where: { id },
    select: {
      deletedAt: true,
      disabledAt: true,
      blockedAt: true,
      owner: { select: { blockedAt: true, deletedAt: true } },
      expiresAt: true,
      clickLimit: true,
      totalClicks: true,
      passwordHash: true,
    },
  });
  const state = row && !row.deletedAt ? linkState(row, at) : "off";
  if (!row || state === "off" || state === "blocked") return missing();
  if (state === "expired") return expired();
  if (state === "full" && !evenFull) return full();
  return row;
}

async function claim(click: ClickInput, status: 302 | 303, passwordHash: string | null): Promise<Response> {
  const url = await claimClick(click);
  if (url) return letThrough(url, status, passwordHash, click.at);
  // Someone else took the last click a moment ago, or the owner just changed the link.
  const rules = await readRules(click.linkId, click.at);
  return rules instanceof Response ? rules : full();
}

async function follow(request: Request, { params }: RouteContext<"/[code]">) {
  const at = new Date();
  const link = await lookUp(request, (await params).code, at);
  if (link instanceof Response) return link;
  const click = visit(request, link.id, at);

  if (!("guarded" in link)) {
    if (link.expiresAt && new Date(link.expiresAt) <= at) return expired();
    recordLater(click);
    return click.traffic === "PREFETCH" ? noPreload() : leadTo(link.url, 302);
  }

  const rules = await readRules(link.id, at);
  if (rules instanceof Response) return rules;
  if (click.traffic !== "HUMAN") recordLater(click);
  if (click.traffic === "PREFETCH") return noPreload();
  // The form has a visit of its own: this one may just have been saved as a bot.
  const visitId = randomUUID();
  if (rules.passwordHash !== null) return askPassword({ ...click, visitId });
  if (click.traffic === "HUMAN") return claim(click, 302, null);

  // Bots and previews use up no clicks, so they are not told the destination:
  // anyone can claim to be a bot. A person mistaken for one can press the button.
  return page(
    200,
    "One more step",
    "This link works for a limited number of visits. Yours counts when you continue.",
    { password: false, button: "Continue", from: click.referrerHost, visitId },
  );
}

/** The password form, or the button for people who were mistaken for a bot. */
async function submit(request: Request, { params }: RouteContext<"/[code]">) {
  const at = new Date();
  const link = await lookUp(request, (await params).code, at);
  if (link instanceof Response) return link;
  // This visit may be the one that filled the link, sent a second time.
  const rules = await readRules(link.id, at, { evenFull: true });
  if (rules instanceof Response) return rules;

  const form = await readForm(request, FORM_BYTES);
  if (!form) return page(413, "That was too much", "Go back and enter only the password.");
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
  };
  const from = /^[a-z0-9.-]{1,255}$/.test(text("from")) ? text("from") : null;
  const visitId = z.uuid().safeParse(text("visit")).data ?? randomUUID();
  const click: ClickInput = { ...visit(request, link.id, at), visitId, traffic: "HUMAN", referrerHost: from };

  if (rules.passwordHash !== null) {
    if (!text("password")) return askPassword(click, "Enter the password.");
    const key = visitorHash(env().VISITOR_HASH_SECRET, {
      scope: `password:${link.id}`,
      day: "",
      ip: networkOf(click.ip),
      agent: "",
    });
    try {
      // Counted before checking, so tries sent at the same time all count.
      const [mayTry, shut] = await Promise.all([allowed("password", key), usedUp("passwordLink", link.id)]);
      if (!mayTry || shut) {
        return askPassword(click, "Too many wrong tries. Wait ten minutes, then try again.", 429);
      }
    } catch {
      // Without the counter a password could be guessed, so the link stays shut.
      return askPassword(click, "TapTrail could not check this. Try again in a moment.", 503);
    }
    if (!(await passwordMatches(text("password"), rules.passwordHash))) {
      note("wrongPassword");
      await allowed("passwordLink", link.id).catch((error: unknown) => reportError("Password tries not counted", error));
      return askPassword(click, "That password is not right. Try again.");
    }
    await forget("password", key).catch((error: unknown) => reportError("Password tries not reset", error));
  }

  const before = await countedVisit(click);
  if (!before) return claim(click, 303, rules.passwordHash);
  if (at.getTime() - before.at.getTime() < SAME_VISIT_MS) {
    return letThrough(before.destination, 303, rules.passwordHash, at);
  }
  return claim({ ...click, visitId: randomUUID() }, 303, rules.passwordHash);
}

/** A failed database shows a page that says what to do, not the browser's own error. */
const safely =
  (answer: typeof follow) =>
  async (...visit: Parameters<typeof follow>): Promise<Response> => {
    if (flooding("links", visit[0].headers)) return slowDown();
    try {
      return await answer(...visit);
    } catch (error) {
      unstable_rethrow(error);
      after(() => reportError("Short link", error));
      return broken();
    }
  };

export const GET = safely(follow);
export const HEAD = GET;
export const POST = safely(submit);
