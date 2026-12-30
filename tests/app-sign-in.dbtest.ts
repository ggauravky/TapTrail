import { createHash, randomBytes } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cookiesOf, fakeGoogle } from "./google-kit";

/** Stands in for the browser's cookies inside server actions. */
const browser = vi.hoisted(() => ({ cookie: "" }));
const limits = vi.hoisted(() => ({ blocked: new Set<string>() }));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("react", async (real) => ({ ...(await real<typeof import("react")>()), cache: <T,>(get: T) => get }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ cookie: browser.cookie, host: "localhost:3000", "x-forwarded-for": "203.0.113.9" }),
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {}, getAll: () => [] }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error("redirect"), { to });
  },
}));
vi.mock("next/server", async (real) => ({ ...(await real<typeof import("next/server")>()), after: () => {}, connection: async () => {} }));
vi.mock("@/lib/security/rate-limit", () => ({ allowed: async (rule: string) => !limits.blocked.has(rule), leftOf: async () => 100 }));

import { NextRequest } from "next/server";
import { GET as discovery } from "@/app/.well-known/oauth-authorization-server/api/auth/route";
import { GET as resource } from "@/app/.well-known/oauth-protected-resource/api/mcp/route";
import { GET as callback } from "@/app/api/auth/callback/google/route";
import { GET as authorize } from "@/app/api/auth/oauth2/authorize/route";
import { POST as register } from "@/app/api/auth/oauth2/register/route";
import { POST as revoke } from "@/app/api/auth/oauth2/revoke/route";
import { POST as exchange } from "@/app/api/auth/oauth2/token/route";
import { userOf } from "@/lib/auth";
import { db } from "@/lib/db";
import { identity } from "@/lib/identity";
import { disconnect } from "@/lib/keys/actions";
import { listConnections } from "@/lib/keys/queries";
import { withAccount } from "@/lib/mcp/gate";
import { answerMcp } from "@/lib/mcp/server";
import { answerApp, type AnswerState } from "@/lib/sign-in/app-actions";
import { appQuery } from "@/lib/sign-in/app-query";
import { readAppRequest } from "@/lib/sign-in/app-request";
import { startSignIn } from "@/lib/sign-in/actions";

const SITE = "http://localhost:3000";
const RESOURCE = `${SITE}/api/mcp`;
const BACK = "http://127.0.0.1:43110/callback";
const tag = Math.random().toString(36).slice(2, 10);
const google = fakeGoogle(SITE);
const clients: string[] = [];

beforeEach(() => {
  browser.cookie = "";
  limits.blocked.clear();
});
afterAll(async () => {
  const people = await db().authUser.findMany({ where: { email: { endsWith: `-${tag}@google.example` } }, select: { id: true } });
  const ids = people.map(({ id }) => id);
  await db().authUser.deleteMany({ where: { id: { in: ids } } });
  await db().user.deleteMany({ where: { id: { in: ids } } });
  await db().oauthClient.deleteMany({ where: { clientId: { in: clients } } });
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

type Json = Record<string, unknown>;
const json = async (reply: Response) => (await reply.json()) as Json;

async function addApp(more: Json = {}): Promise<{ status: number; body: Json; id: string }> {
  const reply = await register(
    new Request(`${SITE}/api/auth/oauth2/register`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://inspector.example" },
      body: JSON.stringify({ client_name: "Test helper", redirect_uris: [BACK], grant_types: ["authorization_code", "refresh_token"], token_endpoint_auth_method: "none", ...more }),
    }),
  );
  const body = await json(reply);
  const id = String(body.client_id ?? "");
  if (id) clients.push(id);
  return { status: reply.status, body, id };
}

function ask(clientId: string, change: Record<string, string | null> = {}) {
  const verifier = randomBytes(32).toString("base64url");
  const url = new URL(`${SITE}/api/auth/oauth2/authorize`);
  const all: Record<string, string | null> = {
    response_type: "code",
    client_id: clientId,
    redirect_uri: BACK,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    state: "their-state",
    scope: "links:read links:write",
    resource: RESOURCE,
    ...change,
  };
  for (const [name, value] of Object.entries(all)) if (value !== null) url.searchParams.set(name, value);
  return { url, verifier };
}
const visit = async (url: URL) => {
  const reply = await authorize(new Request(url, { headers: { cookie: browser.cookie, accept: "text/html", "sec-fetch-mode": "navigate" } }));
  return new URL(reply.headers.get("location") ?? "about:blank", SITE);
};

/** Through Google, from the sign-in page an app led to. Returns where the person arrives. */
async function throughGoogle(at: URL, name: string): Promise<URL> {
  google.profile = { sub: `${name}-${tag}`, email: `${name}-${tag}@google.example` };
  const data = new FormData();
  data.set("app", appQuery(at.searchParams) ?? "");
  const cookies: string[] = [];
  const { signInSocial } = identity().api;
  // The cookie of a server action goes through Next.js, so here it is read from the reply.
  const spy = vi.spyOn(identity().api, "signInSocial").mockImplementation((async (input: Parameters<typeof signInSocial>[0]) => {
    const reply = (await signInSocial({ ...input, asResponse: true } as never)) as unknown as Response;
    cookies.push(cookiesOf(reply));
    return reply.json();
  }) as never);
  const to = await startSignIn(data).then(() => "", (error: { to?: string }) => error.to ?? "");
  spy.mockRestore();
  expect(to).toContain("https://accounts.google.com/");
  const state = new URL(to).searchParams.get("state");
  const reply = await callback(
    new NextRequest(`${SITE}/api/auth/callback/google?code=ok&state=${state}`, { headers: { cookie: cookies.join("; "), accept: "text/html", "sec-fetch-mode": "navigate" } }),
  );
  browser.cookie = cookiesOf(reply);
  return new URL(reply.headers.get("location") ?? "about:blank", SITE);
}

const me = async () => (await userOf(new Headers({ cookie: browser.cookie })))?.id ?? "";
async function answer(at: URL, choice: "allow" | "cancel", person?: string): Promise<AnswerState> {
  const data = new FormData();
  data.set("query", appQuery(at.searchParams) ?? "");
  data.set("person", person ?? (await me()));
  data.set("answer", choice);
  return answerApp({}, data);
}
const form = (body: Record<string, string>) => ({ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body).toString() });
const getToken = async (body: Record<string, string>) => {
  const reply = await exchange(new Request(`${SITE}/api/auth/oauth2/token`, form(body)));
  return { status: reply.status, body: await json(reply), headers: reply.headers };
};
const trade = (clientId: string, code: string, verifier: string) =>
  getToken({ grant_type: "authorization_code", client_id: clientId, code, code_verifier: verifier, redirect_uri: BACK });
const renew = (clientId: string, token: unknown) => getToken({ grant_type: "refresh_token", client_id: clientId, refresh_token: String(token) });
async function call(bearer: unknown, name = "list_links", input: Json = {}) {
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: input } });
  const headers = { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${String(bearer)}` };
  const reply = await withAccount(new Request(RESOURCE, { method: "POST", headers, body }), answerMcp);
  return { status: reply.status, text: await reply.text(), header: reply.headers.get("www-authenticate") ?? "" };
}
const claimsOf = (token: unknown) => JSON.parse(Buffer.from(String(token).split(".")[1] ?? "", "base64url").toString()) as Json;

/** The whole way: sign in, allow, get tokens. */
async function connect(name: string, change: Record<string, string | null> = {}) {
  const { id } = await addApp();
  const { url, verifier } = ask(id, change);
  const question = await throughGoogle(await visit(url), name);
  const { url: back } = await answer(question, "allow");
  const code = new URL(back ?? "about:blank").searchParams.get("code") ?? "";
  return { id, verifier, code, tokens: await trade(id, code, verifier) };
}

describe("what an app finds first", () => {
  it("leads from our address to the sign-in server, which lists only what is open", async () => {
    const first = await json(await resource());
    expect(first).toMatchObject({ resource: RESOURCE, authorization_servers: [`${SITE}/api/auth`], scopes_supported: ["links:read", "links:write"] });
    const page = await json(await discovery());
    expect(page).toMatchObject({
      issuer: `${SITE}/api/auth`,
      authorization_endpoint: `${SITE}/api/auth/oauth2/authorize`,
      token_endpoint: `${SITE}/api/auth/oauth2/token`,
      registration_endpoint: `${SITE}/api/auth/oauth2/register`,
      revocation_endpoint: `${SITE}/api/auth/oauth2/revoke`,
      jwks_uri: `${SITE}/api/auth/jwks`,
      code_challenge_methods_supported: ["S256"],
      client_id_metadata_document_supported: true,
    });
    expect(Object.keys(page).filter((name) => /introspect|userinfo|end_session|dpop/.test(name))).toEqual([]);
    expect(page.grant_types_supported).toEqual(["authorization_code", "refresh_token"]);
  });

  it("registers an app without an account, with no more than our permissions, and has a limit", async () => {
    const app = await addApp({ client_name: "Test helper" });
    expect(app.status).toBeLessThan(300);
    const saved = await db().oauthClient.findUniqueOrThrow({ where: { clientId: app.id } });
    expect(saved).toMatchObject({ userId: null, name: "Test helper" });
    expect([...saved.scopes].sort()).toEqual(["links:read", "links:write", "offline_access"]);
    expect((await addApp({ redirect_uris: ["javascript:alert(1)"] })).status).toBe(400);
    expect((await addApp({ client_name: "x".repeat(20_000) })).status).toBe(413);
    limits.blocked.add("register");
    expect((await addApp()).status).toBe(429);
  });
});

describe("connecting", () => {
  it("goes through Google, asks the person, and gives a token that is only for our address", async () => {
    const { id } = await addApp();
    const { url, verifier } = ask(id);
    const signIn = await visit(url);
    expect(signIn.pathname).toBe("/sign-in");
    const question = await throughGoogle(signIn, "ann");
    expect(question.pathname).toBe("/sign-in/allow");
    const query = appQuery(question.searchParams) ?? "";
    expect(await readAppRequest(query)).toEqual({ clientId: id, name: "Test helper", host: null, back: null, scopes: ["links:read", "links:write"] });
    // Nothing is connected before the person says yes.
    const person = await me();
    expect(person).toMatch(/^user_/);
    expect(await db().apiKey.count({ where: { ownerId: person } })).toBe(0);

    const reply = await answer(question, "allow");
    const back = new URL(reply.url ?? "");
    expect(`${back.origin}${back.pathname}`).toBe(BACK);
    expect(back.searchParams.get("state")).toBe("their-state");
    expect(back.searchParams.get("iss")).toBe(`${SITE}/api/auth`);
    const code = back.searchParams.get("code") ?? "";

    const { status, body, headers } = await trade(id, code, verifier);
    expect(status).toBe(200);
    expect(headers.get("access-control-allow-origin")).toBe("*");
    expect(headers.get("set-cookie")).toBeNull();
    expect(claimsOf(body.access_token)).toMatchObject({ iss: `${SITE}/api/auth`, aud: RESOURCE, azp: id, sub: person });
    expect((await call(body.access_token)).status).toBe(200);
    expect(await listConnections(person)).toMatchObject([{ name: "Test helper", state: "on" }]);
    // A code works once.
    expect((await trade(id, code, verifier)).status).toBeGreaterThanOrEqual(400);
  });

  it("fills in what older apps leave out", async () => {
    const { tokens } = await connect("bea", { resource: null, scope: null });
    expect(tokens.status).toBe(200);
    expect(tokens.body.refresh_token).toEqual(expect.any(String));
    expect(claimsOf(tokens.body.access_token)).toMatchObject({ aud: RESOURCE });
    const more = await connect("bea", { scope: "openid email links:read" });
    expect(String(more.tokens.body.scope).split(" ").sort()).toEqual(["links:read", "offline_access"]);
    expect((await call(more.tokens.body.access_token)).status).toBe(200);
    const change = await call(more.tokens.body.access_token, "shorten_link", { links: [{ url: "https://example.com/" }] });
    expect(change.status).toBe(403);
    expect(change.header).toContain('error="insufficient_scope"');
  });

  it("does not ask again for what is already allowed", async () => {
    const { id } = await connect("cat");
    const again = await visit(ask(id).url);
    expect(`${again.origin}${again.pathname}`).toBe(BACK);
    expect(again.searchParams.get("code")).toBeTruthy();
  });

  it("tells the app when the person says no, and connects nothing", async () => {
    const { id } = await addApp();
    const question = await throughGoogle(await visit(ask(id).url), "dan");
    const reply = await answer(question, "cancel");
    expect(reply.allowed).toBe(false);
    expect(new URL(reply.url ?? "").searchParams.get("error")).toBe("access_denied");
    expect(await db().apiKey.count({ where: { ownerId: await me() } })).toBe(0);
  });
});

describe("refusals", () => {
  it("needs PKCE, a known way back and our own address", async () => {
    const { id } = await addApp();
    expect((await visit(ask(id, { code_challenge: null, code_challenge_method: null }).url)).searchParams.get("error")).toBe("invalid_request");
    expect((await visit(ask(id, { code_challenge_method: "plain" }).url)).searchParams.get("error")).toBe("invalid_request");
    expect((await visit(ask(id, { resource: "https://other.example/mcp" }).url)).searchParams.get("error")).toBe("invalid_target");
    expect((await visit(ask(id, { scope: "openid" }).url)).searchParams.get("error")).toBe("invalid_scope");
    const elsewhere = await visit(ask(id, { redirect_uri: "https://evil.example/" }).url);
    expect(elsewhere.origin + elsewhere.pathname).toBe(`${SITE}/sign-in/allow`);
  });

  it("explains an app that still uses its old connection", async () => {
    const to = await visit(ask("an-id-from-before").url);
    expect(to.pathname + to.search).toBe("/sign-in/allow?error=invalid_client");
  });

  it("gives no token without the right verifier or to another app", async () => {
    const { id } = await addApp();
    const other = await addApp();
    const { url, verifier } = ask(id);
    const question = await throughGoogle(await visit(url), "eve");
    const code = new URL((await answer(question, "allow")).url ?? "").searchParams.get("code") ?? "";
    expect((await trade(other.id, code, verifier)).status).toBeGreaterThanOrEqual(400);
    const next = new URL((await visit(ask(id).url)).href).searchParams.get("code") ?? "";
    expect((await trade(id, next, "a".repeat(43))).status).toBeGreaterThanOrEqual(400);
  });

  it("does not accept a changed request, or an answer for another person", async () => {
    const { id } = await addApp();
    const question = await throughGoogle(await visit(ask(id, { scope: "links:read" }).url), "fay");
    const changed = new URL(question);
    changed.searchParams.set("scope", "links:read links:write offline_access");
    expect(await answer(changed, "allow")).toMatchObject({ problem: "expired" });
    expect(await answer(question, "allow", "user_someone_else")).toMatchObject({ problem: "other-account" });
    expect(await db().apiKey.count({ where: { ownerId: await me() } })).toBe(0);
    browser.cookie = "";
    await expect(answer(question, "allow", "x")).rejects.toMatchObject({ to: expect.stringMatching(/^\/sign-in\?.*sig=/) });
  });

  it("does not take a website session for a token", async () => {
    await connect("gil");
    const session = decodeURIComponent(/session_token=([^;]+)/.exec(browser.cookie)?.[1] ?? "");
    expect(session).not.toBe("");
    expect((await call(session)).status).toBe(401);
  });
});

describe("staying connected and leaving", () => {
  it("renews the token, and the old one of the pair is used up", async () => {
    const { id, tokens } = await connect("hal");
    const second = await renew(id, tokens.body.refresh_token);
    expect(second.status).toBe(200);
    expect(second.body.refresh_token).not.toBe(tokens.body.refresh_token);
    expect(claimsOf(second.body.access_token)).toMatchObject({ aud: RESOURCE, azp: id });
    expect((await call(second.body.access_token)).status).toBe(200);
  });

  it("disconnects at once: no calls, no renewal, and a new question", async () => {
    const { id, tokens } = await connect("ida");
    const person = await me();
    const [app] = await listConnections(person);
    expect(await disconnect(app?.id ?? "")).toMatchObject({ ok: true });
    const refused = await call(tokens.body.access_token);
    expect(refused.status).toBe(401);
    expect(refused.header).toContain("resource_metadata=");
    expect((await renew(id, tokens.body.refresh_token)).body.error).toBe("invalid_grant");
    expect((await listConnections(person))[0]).toMatchObject({ state: "off" });

    const { url, verifier } = ask(id);
    const question = await visit(url);
    expect(question.pathname).toBe("/sign-in/allow");
    const code = new URL((await answer(question, "allow")).url ?? "").searchParams.get("code") ?? "";
    const again = await trade(id, code, verifier);
    expect((await call(again.body.access_token)).status).toBe(200);
    expect(await listConnections(person)).toMatchObject([{ id: app?.id, state: "on" }]);
  });

  it("lets an app give its access back", async () => {
    const { id, tokens } = await connect("jan");
    const body = { client_id: id, token: String(tokens.body.refresh_token), token_type_hint: "refresh_token" };
    expect((await revoke(new Request(`${SITE}/api/auth/oauth2/revoke`, form(body)))).status).toBe(200);
    expect((await renew(id, tokens.body.refresh_token)).status).toBe(400);
  });

  it("ends with the account", async () => {
    const { id, tokens } = await connect("kim");
    const person = await me();
    await db().user.update({ where: { id: person }, data: { deletedAt: new Date() } });
    await db().authUser.delete({ where: { id: person } });
    expect((await call(tokens.body.access_token)).status).toBe(401);
    expect((await renew(id, tokens.body.refresh_token)).status).toBe(400);
    await db().user.delete({ where: { id: person } });
  });

  it("keeps no token as it is, and no network address", async () => {
    const { tokens } = await connect("lea");
    const rows = JSON.stringify([
      await db().oauthRefreshToken.findMany({ where: { userId: await me() } }),
      await db().oauthAccessToken.findMany({ where: { userId: await me() } }),
      await db().authSession.findMany({ where: { userId: await me() } }),
    ]);
    expect(rows).not.toContain(String(tokens.body.refresh_token));
    expect(rows).not.toContain(String(tokens.body.access_token).split(".")[2]);
    expect(rows).not.toContain("203.0.113.9");
  });
});
