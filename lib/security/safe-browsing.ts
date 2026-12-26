import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { isThreat, type Threat } from "@/lib/security/threats";

const TIMEOUT = 2000;
/** Google allows acting on an entry only if it was fetched in the last 30 minutes. */
const LONGEST = 30 * 60_000;
const MANY = 5000;

const response = z.object({
  fullHashes: z
    .array(
      z.object({
        fullHash: z.string(),
        fullHashDetails: z
          .array(z.object({ threatType: z.string(), attributes: z.array(z.string()).default([]) }))
          .default([]),
      }),
    )
    .default([]),
  cacheDuration: z.string().optional(),
});

type Known = { until: number; threats: Map<string, Threat> };
/** What Google said about each prefix. It asks clients to keep answers for a while. */
const known = new Map<string, Known>();

/** Google's way to write an address, so the same page always gets the same hash. */
function canonical(address: string): { host: string; path: string; query: string } {
  const url = new URL(address);
  let text = `${url.pathname}${url.search}`.replace(/[\t\r\n]/g, "");
  // On bytes, not characters: an escape may stand for only a part of a character.
  let bytes = Buffer.from(text, "utf8").toString("latin1");
  do {
    text = bytes;
    bytes = text.replace(/%([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
  } while (bytes !== text);

  const mark = text.indexOf("?");
  const query = mark < 0 ? "" : text.slice(mark);
  const steps: string[] = [];
  const parts = (mark < 0 ? text : text.slice(0, mark)).split("/").slice(1);
  for (const part of parts) {
    if (part === "..") steps.pop();
    else if (part && part !== ".") steps.push(part);
  }
  const folder = /(?:^|\/)\.{0,2}$/.test(parts.join("/"));
  const path = `/${steps.join("/")}${folder && steps.length > 0 ? "/" : ""}`;

  const escape = (value: string) =>
    value.replace(/[^\x21-\x7e]|[#%]/g, (letter) => `%${letter.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`);
  // new URL() already made the host lowercase, ASCII and, for IPv4, four numbers.
  const host = url.hostname.replace(/^\.+|\.+$/g, "").replace(/\.{2,}/g, ".");
  return { host, path: escape(path), query: escape(query) };
}

/** The host and path combinations that Google may list for an address. */
export function expressions(address: string): string[] {
  const { host, path, query } = canonical(address);
  const hosts = new Set([host]);
  if (!host.startsWith("[") && !/^[\d.]+$/.test(host)) {
    // Starts at two labels instead of using the Public Suffix List. That can add
    // "co.uk/", which Google never lists, and misses nothing.
    const labels = host.split(".");
    for (let size = Math.min(5, labels.length); size >= 2; size--) hosts.add(labels.slice(-size).join("."));
  }
  const paths = new Set([path + query, path, "/"]);
  const folders = path.split("/").slice(1, -1);
  for (let size = 1; size <= Math.min(3, folders.length); size++) paths.add(`/${folders.slice(0, size).join("/")}/`);
  return [...hosts].flatMap((name) => [...paths].map((place) => name + place));
}

/** The first enforceable threat. Google wants entries with unknown values ignored. */
function threatIn(details: { threatType: string; attributes: string[] }[]): Threat | undefined {
  return details.map((detail) => (detail.attributes.length === 0 ? detail.threatType : "")).find(isThreat);
}

async function ask(prefixes: string[]): Promise<Map<string, Known>> {
  const query = new URLSearchParams([["alt", "json"], ...prefixes.map((prefix) => ["hashPrefixes", prefix])]);
  const reply = await fetch(`https://safebrowsing.googleapis.com/v5/hashes:search?${query}`, {
    // In a header, because addresses of requests end up in logs and traces.
    headers: { "x-goog-api-key": env().SAFE_BROWSING_API_KEY },
    signal: AbortSignal.timeout(TIMEOUT),
    cache: "no-store",
  });
  if (!reply.ok) throw Object.assign(new Error(), { name: `SafeBrowsing${reply.status}` });
  const { fullHashes, cacheDuration } = response.parse(await reply.json());

  const seconds = Number(/^(\d+(?:\.\d+)?)s$/.exec(cacheDuration ?? "")?.[1] ?? 0);
  const until = Date.now() + Math.min(seconds * 1000, LONGEST);
  const answer = new Map(prefixes.map((prefix): [string, Known] => [prefix, { until, threats: new Map() }]));
  for (const { fullHash, fullHashDetails } of fullHashes) {
    const threat = threatIn(fullHashDetails);
    const prefix = Buffer.from(fullHash, "base64").subarray(0, 4).toString("base64");
    if (threat) answer.get(prefix)?.threats.set(fullHash, threat);
  }
  if (known.size > MANY) known.clear();
  for (const [prefix, entry] of answer) known.set(prefix, entry);
  return answer;
}

/**
 * Asks Google Safe Browsing about an address. Google gets only the first 4 bytes
 * of hashes, never the address. Returns null for "not listed", and also when the
 * check is off or Google does not answer: that must not stop people from working.
 */
export async function findThreat(address: string): Promise<Threat | null> {
  if (!env().SAFE_BROWSING_API_KEY) return null;
  try {
    const hashes = expressions(address).map((text) => createHash("sha256").update(text, "latin1").digest());
    const wanted = hashes.map((hash) => ({
      full: hash.toString("base64"),
      prefix: hash.subarray(0, 4).toString("base64"),
    }));
    const now = Date.now();
    const answers = new Map<string, Known>();
    for (const { prefix } of wanted) {
      const entry = known.get(prefix);
      if (entry && entry.until > now) answers.set(prefix, entry);
    }
    const missing = [...new Set(wanted.map(({ prefix }) => prefix))].filter((prefix) => !answers.has(prefix));
    if (missing.length > 0) for (const [prefix, entry] of await ask(missing)) answers.set(prefix, entry);
    for (const { full, prefix } of wanted) {
      const threat = answers.get(prefix)?.threats.get(full);
      if (threat) return threat;
    }
    return null;
  } catch (error) {
    await reportError("Safe Browsing", error);
    return null;
  }
}
