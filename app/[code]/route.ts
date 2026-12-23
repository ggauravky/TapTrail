import { after } from "next/server";
import { countryOf, deviceOf, referrerHostOf, trafficType } from "@/lib/clicks/classify";
import { claimClick, recordClick, type ClickInput } from "@/lib/clicks/record";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { isCodeShape, isReserved } from "@/lib/links/code";
import { findLink } from "@/lib/links/find-link";
import { SOURCE_PARAM, toSource } from "@/lib/links/source";
import { linkState } from "@/lib/links/state";
import { visitorPage, type VisitorForm } from "@/lib/links/visitor-page";
import { passwordMatches } from "@/lib/security/password";
import { allowed, forget } from "@/lib/security/rate-limit";
import { clientIp, utcDay, visitorHash } from "@/lib/security/visitor";

const NO_STORE = "private, no-store";

function page(status: number, title: string, text: string, form?: VisitorForm): Response {
  return new Response(visitorPage(title, text, form), {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": NO_STORE,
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

/** 303 after a form, so the browser follows with a GET and leaves the password behind. */
const leadTo = (url: string, status: 302 | 303) =>
  new Response(null, { status, headers: { Location: url, "Cache-Control": NO_STORE } });

function askPassword(from: string | null, error?: string, status = error ? 403 : 200) {
  return page(status, "This link is locked", "Enter the password you were given for it.", {
    password: true,
    button: "Open link",
    error,
    from,
  });
}

function visit(request: Request, linkId: string, at: Date): ClickInput {
  const { headers, method, url } = request;
  return {
    linkId,
    at,
    traffic: trafficType(method, headers),
    device: deviceOf(headers),
    country: countryOf(headers),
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
      ip: clientIp(request.headers),
      agent: "",
    }),
  );
  if ("limited" in link) return tooMany();
  if ("missing" in link) return missing();
  return link;
}

/** Reads a guarded link from the database, never from the cache. */
async function readRules(id: string, at: Date) {
  const row = await db().link.findUnique({
    where: { id },
    select: {
      disabledAt: true,
      blockedAt: true,
      owner: { select: { blockedAt: true, deletedAt: true } },
      expiresAt: true,
      clickLimit: true,
      totalClicks: true,
      passwordHash: true,
    },
  });
  const state = row ? linkState(row, at) : "off";
  if (!row || state === "off" || state === "blocked") return missing();
  if (state === "expired") return expired();
  if (state === "full") return full();
  return row;
}

async function claim(click: ClickInput, status: 302 | 303): Promise<Response> {
  const url = await claimClick(click);
  if (url) return leadTo(url, status);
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
    return leadTo(link.url, 302);
  }

  const rules = await readRules(link.id, at);
  if (rules instanceof Response) return rules;
  if (click.traffic !== "HUMAN") recordLater(click);
  if (rules.passwordHash !== null) return askPassword(click.referrerHost);
  if (click.traffic === "HUMAN") return claim(click, 302);

  // Bots and previews use up no clicks, so they are not told the destination:
  // anyone can claim to be a bot. A person mistaken for one can press the button.
  // Browsers throw away a preload that fails and ask again when it is opened.
  return page(
    click.traffic === "PREFETCH" ? 503 : 200,
    "One more step",
    "This link works for a limited number of visits. Yours counts when you continue.",
    { password: false, button: "Continue", from: click.referrerHost },
  );
}

/** The password form, or the button for people who were mistaken for a bot. */
async function submit(request: Request, { params }: RouteContext<"/[code]">) {
  const at = new Date();
  const link = await lookUp(request, (await params).code, at);
  if (link instanceof Response) return link;
  const rules = await readRules(link.id, at);
  if (rules instanceof Response) return rules;

  const form = await request.formData().catch(() => new FormData());
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
  };
  const from = /^[a-z0-9.-]{1,255}$/.test(text("from")) ? text("from") : null;
  const click: ClickInput = { ...visit(request, link.id, at), traffic: "HUMAN", referrerHost: from };

  if (rules.passwordHash !== null) {
    if (!text("password")) return askPassword(from, "Enter the password.");
    const key = visitorHash(env().VISITOR_HASH_SECRET, {
      scope: `password:${link.id}`,
      day: "",
      ip: click.ip,
      agent: "",
    });
    try {
      // Counted before checking, so tries sent at the same time all count.
      if (!(await allowed("password", key))) {
        return askPassword(from, "Too many wrong tries. Wait ten minutes, then try again.", 429);
      }
    } catch {
      // Without the counter a password could be guessed, so the link stays shut.
      return askPassword(from, "TapTrail could not check this. Try again in a moment.", 503);
    }
    if (!(await passwordMatches(text("password"), rules.passwordHash))) {
      return askPassword(from, "That password is not right. Try again.");
    }
    await forget("password", key).catch((error: unknown) => reportError("Password tries not reset", error));
  }
  return claim(click, 303);
}

export const GET = follow;
export const HEAD = follow;
export const POST = submit;
