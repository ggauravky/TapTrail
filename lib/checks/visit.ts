import "server-only";
import { lookup } from "node:dns/promises";
import type { LookupAddress } from "node:dns";
import http, { type IncomingHttpHeaders } from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { siteUrl } from "@/lib/app-url";
import { isPublicAddress, mayVisit } from "@/lib/checks/address";
import type { Outcome } from "@/lib/checks/result";
import { env } from "@/lib/env";
import { ownHosts } from "@/lib/links/own-hosts";

/** For one link, with all its redirects. */
const DEADLINE_MS = 12_000;
/** For one request. */
const ANSWER_MS = 6_000;
const REDIRECTS_MAX = 5;
/** Only headers are ever read. More than this and Node gives up. */
const HEADER_BYTES = 16 * 1024;

type Answer = { status: number; headers: IncomingHttpHeaders };

class Stop extends Error {
  constructor(readonly outcome: Outcome) {
    super(outcome.reason ?? outcome.result);
  }
}
const unknown = (reason: Outcome["reason"], status: number | null = null): Outcome => ({ result: "unknown", reason, status });
const failed = (reason: Outcome["reason"], status: number | null = null): Outcome => ({ result: "failed", reason, status });
const codeOf = (error: unknown) => (error instanceof Error && "code" in error ? String(error.code) : "");

/**
 * Finds the IP address to connect to. One private address among them is enough to
 * refuse: a name that points both ways is a known trick.
 */
async function resolve(host: string, signal: AbortSignal): Promise<LookupAddress> {
  const bare = host.replace(/^\[|\]$/g, "");
  const family = isIP(bare);
  if (family) return { address: bare, family };
  const late = new Promise<never>((_, reject) => {
    signal.addEventListener("abort", () => reject(new Stop(unknown("timeout"))), { once: true });
  });
  let found: LookupAddress[];
  try {
    found = await Promise.race([lookup(host, { all: true }), late]);
  } catch (error) {
    if (error instanceof Stop) throw error;
    // Only "this name does not exist" is a failure of the link. The rest may be our own DNS.
    throw new Stop(codeOf(error) === "ENOTFOUND" ? failed("domain") : unknown("connection"));
  }
  if (found.length === 0 || !found.every(({ address }) => isPublicAddress(address))) throw new Stop(unknown("address"));
  return found.find(({ family }) => family === 4) ?? found[0];
}

/**
 * One request, to exactly the IP address that was checked. The name is not looked
 * up again, so DNS cannot answer differently a moment later. The connection is cut
 * as soon as the headers are there: the page itself is never loaded.
 */
function ask(url: URL, method: "HEAD" | "GET", to: LookupAddress, deadline: AbortSignal): Promise<Answer> {
  return new Promise((done, reject) => {
    const request = (url.protocol === "https:" ? https : http).request(url, {
      method,
      agent: false,
      signal: AbortSignal.any([deadline, AbortSignal.timeout(ANSWER_MS)]),
      maxHeaderSize: HEADER_BYTES,
      headers: {
        "user-agent": `Mozilla/5.0 (compatible; TapTrail-LinkCheck/1.0; +${new URL("/docs/broken-link-check", siteUrl())})`,
        accept: "text/html,*/*;q=0.8",
        "accept-language": "en,*;q=0.5",
      },
      lookup: (_host, options, answer) => {
        if (options.all) answer(null, [to]);
        else answer(null, to.address, to.family);
      },
    });
    request.on("socket", (socket) =>
      socket.on("connect", () => {
        if (!isPublicAddress(socket.remoteAddress ?? "")) request.destroy(new Stop(unknown("address")));
      }),
    );
    request.on("response", (response) => {
      done({ status: response.statusCode ?? 0, headers: response.headers });
      response.destroy();
      request.destroy();
    });
    request.on("error", reject);
    request.end();
  });
}

/** These say "the page is gone" or "the site is down". 503 is left out: shops and bot walls send it to programs. */
const GONE = new Set([404, 410]);
const DOWN = new Set([500, 502, 504, 520, 521, 522, 523, 524, 525, 526, 530]);

export function judge({ status, headers }: Answer): Outcome {
  // Cloudflare says it when it stops a program, whatever the number is.
  if (headers["cf-mitigated"]) return unknown("refused", status);
  if (status >= 200 && status < 400) return { result: "ok", reason: null, status };
  if (GONE.has(status)) return failed("gone", status);
  if (DOWN.has(status)) return failed("down", status);
  return unknown("refused", status);
}

/** Some sites answer HEAD wrongly, so only a normal request may say that something is wrong. */
async function open(url: URL, deadline: AbortSignal): Promise<Answer> {
  const to = await resolve(url.hostname, deadline);
  try {
    const answer = await ask(url, "HEAD", to, deadline);
    if (answer.status >= 200 && answer.status < 400) return answer;
  } catch (error) {
    if (error instanceof Stop) throw error;
  }
  return ask(url, "GET", to, deadline);
}

/** Opens an address like a careful visitor and says whether it works. Never throws. */
export async function visit(destination: string): Promise<Outcome> {
  const deadline = AbortSignal.timeout(DEADLINE_MS);
  const own = ownHosts(env().NEXT_PUBLIC_APP_URL);
  try {
    let url = new URL(destination);
    for (let hop = 0; hop <= REDIRECTS_MAX; hop++) {
      // Every redirect goes through the same checks as the first address.
      if (!mayVisit(url, own)) return unknown("address");
      const answer = await open(url, deadline);
      const next = answer.headers.location;
      if (answer.status < 300 || answer.status >= 400 || answer.status === 304 || !next) return judge(answer);
      if (!URL.canParse(next, url)) return unknown("redirects", answer.status);
      url = new URL(next, url);
    }
    return unknown("redirects");
  } catch (error) {
    if (error instanceof Stop) return error.outcome;
    const code = codeOf(error);
    if (deadline.aborted || code === "ABORT_ERR" || code === "ETIMEDOUT") return unknown("timeout");
    // Browsers accept some certificates that Node does not, so this is no proof.
    return unknown(/CERT|SSL|TLS|SIGNATURE|ALTNAME/.test(code) ? "certificate" : "connection");
  }
}
