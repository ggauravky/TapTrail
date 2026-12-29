import "server-only";
import { decodeJwt, verifyJwt } from "@clerk/backend/jwt";
import { z } from "zod";
import { issuer, resourceUrl } from "@/lib/mcp/oauth";
import { isScope, type Scope } from "@/lib/mcp/scopes";

/** Tokens of apps that signed in. Checked here without asking Clerk each time, and never logged or kept. */

export type Token = { userId: string; clientId: string; scopes: readonly Scope[] };

/**
 * The token from the header, or null when this is not one. API keys start with
 * "tt_" and have no dots, so they never come this way. "oat_" is the other kind
 * of token Clerk can make. We do not use it, but an app that has one must sign in again.
 */
export function readToken(header: string): string | null {
  const [, token] = /^Bearer +(oat_\S+|[\w-]+\.[\w-]+\.[\w-]+) *$/i.exec(header) ?? [];
  return token ?? null;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

let keys = new Map<string, JsonWebKey>();
let askedAt = 0;
let goodUntil = 0;
let loading: Promise<void> | null = null;

const keySet = z.object({ keys: z.array(z.looseObject({ kid: z.string(), kty: z.literal("RSA") })) });

async function load(): Promise<void> {
  askedAt = Date.now();
  const reply = await fetch(`${issuer()}/.well-known/jwks.json`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
  if (!reply.ok) throw new Error(`Clerk's keys: status ${reply.status}`);
  keys = new Map(keySet.parse(await reply.json()).keys.map((key) => [key.kid, key]));
  goodUntil = Date.now() + HOUR;
}

/** One request at a time, however many need it. */
const reload = () => (loading ??= load().finally(() => (loading = null)));

/** Gets the keys ready before the first token comes. When that fails, the token may still ask at once. */
export async function loadKeys(): Promise<void> {
  const before = askedAt;
  if (Date.now() < goodUntil || Date.now() - before < MINUTE) return;
  try {
    await reload();
  } catch (error) {
    askedAt = before;
    throw error;
  }
}

/** Made-up key names cannot make us ask Clerk more than once a minute. */
async function findKey(id: string): Promise<JsonWebKey | undefined> {
  const now = Date.now();
  if (loading || (now - askedAt >= MINUTE && (now >= goodUntil || !keys.has(id)))) {
    try {
      await reload();
    } catch (error) {
      // Keys we already have stay good while Clerk is away.
      if (!keys.has(id)) throw error;
    }
  }
  const key = keys.get(id);
  // Not the app's fault, so it must not be told that its token is wrong.
  if (!key && Date.now() >= goodUntil) throw new Error("Clerk's keys could not be read");
  return key;
}

const claims = z.object({
  sub: z.string().startsWith("user_"),
  client_id: z.string().min(1).max(2048),
  aud: z.union([z.string(), z.array(z.string())]),
  exp: z.number(),
  scope: z.string().optional(),
  scp: z.array(z.string()).optional(),
});

/** "expired" was a good token once, so its app only has to renew it. Throws when Clerk's keys cannot be read. */
export async function checkToken(token: string): Promise<Token | "expired" | "wrong"> {
  let id: string;
  try {
    id = decodeJwt(token).header.kid;
  } catch {
    return "wrong";
  }
  const key = typeof id === "string" ? await findKey(id) : undefined;
  if (!key) return "wrong";

  let payload: unknown;
  try {
    // Signature, kind of token, issuer and times. Session tokens are another kind, so they are refused.
    payload = await verifyJwt(token, { key, issuer: issuer(), headerType: ["at+jwt", "application/at+jwt"] });
  } catch (error) {
    return (error as { reason?: unknown }).reason === "token-expired" ? "expired" : "wrong";
  }
  const found = claims.safeParse(payload);
  if (!found.success) return "wrong";
  const { sub, client_id, aud, scope, scp } = found.data;
  // Checked here, because verifyJwt lets a token without an audience pass.
  if (![aud].flat().includes(resourceUrl())) return "wrong";
  return { userId: sub, clientId: client_id, scopes: (scp ?? scope?.split(" ") ?? []).filter(isScope) };
}
