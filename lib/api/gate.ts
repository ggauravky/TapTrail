import "server-only";
import { unstable_rethrow } from "next/navigation";
import { after } from "next/server";
import { fail, type Answer } from "@/lib/api/answers";
import { findToken, type Token } from "@/lib/api/caller";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { readApiKey, readKey } from "@/lib/keys/key";
import { readBody } from "@/lib/security/body";
import { flooding } from "@/lib/security/flood";
import { clientNetwork } from "@/lib/security/network";
import { isPaused, PAUSED } from "@/lib/security/pauses";
import { allowed, take } from "@/lib/security/rate-limit";
import { utcDay, visitorHash } from "@/lib/security/visitor";

const MAX_BYTES = 16 * 1024;
const USED_EVERY_MS = 5 * 60_000;

export type Call = { token: Token; request: Request; query: URLSearchParams; /** The JSON that was sent, or undefined. */ json: unknown; /** The same as text. */ text: string };
type Handle<Params> = (call: Call, params: Params) => Promise<Answer>;
type Headers_ = Record<string, string>;

const HEADERS = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };
/** No CORS header on purpose: a key in a web page is a key for everyone. */
const send = ({ status, body, headers }: Answer, more: Headers_ = {}) =>
  status === 204 ? new Response(null, { status, headers: { ...HEADERS, ...more, ...headers } }) : Response.json(body, { status, headers: { ...HEADERS, ...more, ...headers } });

const page = () => new URL("/dashboard/api", env().NEXT_PUBLIC_APP_URL).href;
const wait = { "Retry-After": "60" };

async function wrongKey(request: Request, message: string): Promise<Answer> {
  const ip = clientNetwork(request.headers);
  const network = visitorHash(env().VISITOR_HASH_SECRET, { scope: "api", day: utcDay(new Date()), ip, agent: "" });
  // Servers of many people can share one network, so this never holds up a good key.
  if (!(await allowed("wrongKey", network))) return fail("too_many_requests", "Too many requests with a wrong key. Wait a minute.", undefined, wait);
  return fail("unauthorized", message, undefined, { "WWW-Authenticate": 'Bearer realm="TapTrail API"' });
}

/** The person or team behind the request, or the refusal. */
async function open(request: Request): Promise<Token | Answer> {
  if (flooding("apps", request.headers)) return fail("too_many_requests", "Too many requests from this network. Wait a minute.", undefined, wait);
  const header = request.headers.get("authorization");
  if (!header) return fail("unauthorized", `Send your API key as "Authorization: Bearer <key>". Make one at ${page()}`, undefined, { "WWW-Authenticate": 'Bearer realm="TapTrail API"' });
  const key = readApiKey(header);
  if (!key && readKey(header)) return wrongKey(request, `This is a key for AI assistants, which does not work here. Make an API key at ${page()}`);
  const token = key && (await findToken(key));
  if (!token) return wrongKey(request, `This API key is wrong or was revoked. Make a new one at ${page()}`);
  if (token === "expired") return wrongKey(request, `This API key has expired. Make a new one at ${page()}`);
  if (token === "blocked") return fail("forbidden", "TapTrail blocked this account.");
  return token;
}

/** What is left, in every answer. The limit that would stop the caller first is the one that is told. */
async function count(token: Token): Promise<{ headers: Headers_; refused?: Answer }> {
  const [minute, day] = await Promise.all([take("api", token.id), take("apiDay", token.space.id)]);
  const tightest = !minute.ok ? minute : !day.ok || day.left < minute.left ? day : minute;
  const seconds = Math.max(1, Math.ceil((tightest.reset - Date.now()) / 1000));
  const headers = { "RateLimit-Limit": String(tightest.limit), "RateLimit-Remaining": String(tightest.left), "RateLimit-Reset": String(seconds) };
  if (minute.ok && day.ok) return { headers };
  const message = minute.ok ? "You reached today’s limit of 1,000 requests." : "You reached the limit of 60 requests a minute for this key.";
  return { headers, refused: fail("too_many_requests", message, undefined, { "Retry-After": String(seconds) }) };
}

/** Totals per key and day for its owner and for admins. Nothing about what was asked. */
function remember(token: Token, failed: boolean) {
  after(async () => {
    try {
      const now = new Date();
      const day = new Date(`${utcDay(now)}T00:00:00Z`);
      const errors = failed ? 1 : 0;
      await db().apiDay.upsert({
        where: { tokenId_day: { tokenId: token.id, day } },
        create: { tokenId: token.id, day, requests: 1, errors },
        update: { requests: { increment: 1 }, errors: { increment: errors } },
      });
      if (!token.lastUsedAt || now.getTime() - token.lastUsedAt.getTime() > USED_EVERY_MS) await db().apiToken.update({ where: { id: token.id }, data: { lastUsedAt: now } });
    } catch (error) {
      await reportError("Count API use", error);
    }
  });
}

/**
 * One address of the API. `need` is what its key must be allowed to do. Next.js types
 * `params` as always there, but gives none to an address without a part in brackets.
 */
export function endpoint<Params = Record<string, never>>(need: "read" | "write", handle: Handle<Params>) {
  return async (request: Request, context: { params: Promise<Params> }): Promise<Response> => {
    let token: Token | undefined;
    let limits: Headers_ = {};
    try {
      const found = await open(request);
      if ("status" in found) return send(found);
      token = found;
      const { headers, refused } = await count(token);
      limits = headers;
      const answer = refused ?? (await answerFor(request, token, need, async (call) => handle(call, (await context.params) ?? ({} as Params))));
      remember(token, answer.status >= 400);
      return send(answer, limits);
    } catch (error) {
      // While it builds the site, Next.js tries every GET and stops it with an error of its own.
      unstable_rethrow(error);
      if (token) remember(token, true);
      await reportError("API", error);
      return send(fail("server_error", "Something went wrong at TapTrail. Try again in a moment."), limits);
    }
  };
}

async function answerFor(request: Request, token: Token, need: "read" | "write", handle: (call: Call) => Promise<Answer>): Promise<Answer> {
  if (await isPaused("apiKeys")) return fail("unavailable", PAUSED.apiKeys, undefined, { "Retry-After": "3600" });
  if (need === "write" && !token.canWrite) return fail("forbidden", "This API key may only read. Make one that may also write.");
  const query = new URL(request.url).searchParams;
  let json: unknown;
  let text = "";
  if (request.method === "POST" || request.method === "PATCH") {
    const type = request.headers.get("content-type") ?? "";
    if (!/^application\/json\b/i.test(type)) return fail("bad_request", 'Send JSON, with the header "Content-Type: application/json".');
    const body = await readBody(request, MAX_BYTES);
    if (!body) return fail("too_large", "This request is too long.");
    text = body.toString("utf8");
    try {
      json = JSON.parse(text);
    } catch {
      return fail("bad_request", "This is not valid JSON.");
    }
  }
  return handle({ token, request, query, json, text });
}
