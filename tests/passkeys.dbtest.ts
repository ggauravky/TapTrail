import { createHash, randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cookiesOf, fakeGoogle } from "./google-kit";
import { device } from "./passkey-kit";

/** The browser's cookies, as server actions read and write them. */
const jar = vi.hoisted(() => new Map<string, string>());
const limits = vi.hoisted(() => ({ blocked: new Set<string>() }));
const noted = vi.hoisted(() => [] as string[]);
const cookieHeader = () => [...jar].map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join("; ");
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("react", async (real) => ({ ...(await real<typeof import("react")>()), cache: <T,>(get: T) => get }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ cookie: cookieHeader(), host: "localhost:3000", "x-forwarded-for": "203.0.113.9" }),
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string, options?: { maxAge?: number }) => void (options?.maxAge === 0 ? jar.delete(name) : jar.set(name, value)),
    delete: (name: string) => void jar.delete(name),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error("redirect"), { to });
  },
  notFound: () => {
    throw new Error("404");
  },
}));
vi.mock("next/server", async (real) => ({ ...(await real<typeof import("next/server")>()), after: () => {}, connection: async () => {} }));
vi.mock("@/lib/security/rate-limit", () => ({ allowed: async (rule: string) => !limits.blocked.has(rule), leftOf: async () => 100 }));
vi.mock("@/lib/security/events", () => ({ note: (kind: string) => void noted.push(kind) }));

import { NextRequest } from "next/server";
import { GET as callback } from "@/app/api/auth/callback/google/route";
import { GET as authorize } from "@/app/api/auth/oauth2/authorize/route";
import { POST as register } from "@/app/api/auth/oauth2/register/route";
import { POST as exchange } from "@/app/api/auth/oauth2/token/route";
import { closeAll } from "@/lib/keys/connection";
import { createKey } from "@/lib/keys/actions";
import { GET as exportCsv } from "@/app/api/export/route";
import { currentUserId, requireUserId, visitor } from "@/lib/auth";
import { db } from "@/lib/db";
import { identity } from "@/lib/identity";
import { deleteLinks, turnOffLinks } from "@/lib/links/actions";
import { withAccount } from "@/lib/mcp/gate";
import { answerMcp } from "@/lib/mcp/server";
import { deleteAccount, signOut, signOutEverywhere, startSignIn } from "@/lib/sign-in/actions";
import { answerApp } from "@/lib/sign-in/app-actions";
import { appQuery } from "@/lib/sign-in/app-query";
import { finishPasskeySignIn, removePasskey, renamePasskey, savePasskey, startPasskey, startPasskeySignIn } from "@/lib/sign-in/passkey-actions";
import { listPasskeys } from "@/lib/sign-in/passkey-list";
import { PASSKEYS_MAX } from "@/lib/sign-in/passkeys";
import { CLOSED_PAGE, HINT_COOKIE, START } from "@/lib/sign-in/paths";

const SITE = "http://localhost:3000";
const BACK = "http://127.0.0.1:43111/callback";
const tag = Math.random().toString(36).slice(2, 10);
const google = fakeGoogle(SITE);
const clients: string[] = [];

beforeEach(() => {
  jar.clear();
  limits.blocked.clear();
  noted.length = 0;
});
afterAll(async () => {
  const people = await db().authUser.findMany({ where: { email: { endsWith: `-${tag}@google.example` } }, select: { id: true } });
  const ids = [...people.map(({ id }) => id), ...gone];
  await db().authUser.deleteMany({ where: { id: { in: ids } } });
  await db().user.deleteMany({ where: { id: { in: ids } } });
  await db().oauthClient.deleteMany({ where: { clientId: { in: clients } } });
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
const gone: string[] = [];

const keep = (cookies: string) => {
  for (const cookie of cookies.split("; ").filter(Boolean)) jar.set(cookie.slice(0, cookie.indexOf("=")), decodeURIComponent(cookie.slice(cookie.indexOf("=") + 1)));
};
beforeAll(() => {
  // Better Auth hands its cookies to Next.js itself, which is not here. So they are read from its replies.
  const api = identity().api as unknown as Record<string, (input: object) => Promise<{ headers: Headers; response: unknown }>>;
  for (const name of ["signInSocial", "generatePasskeyAuthenticationOptions", "verifyPasskeyAuthentication", "generatePasskeyRegistrationOptions", "verifyPasskeyRegistration"]) {
    const real = api[name];
    api[name] = (async (input: object) => {
      const { headers, response } = await real({ ...input, returnHeaders: true });
      keep(cookiesOf(new Response(null, { headers })));
      return response;
    }) as never;
  }
});
const sentTo = async (work: Promise<unknown>): Promise<string> =>
  work.then(() => "nowhere", (error: { to?: string }) => error.to ?? Promise.reject(error));

/** The page after Google. `app` is the signed request of an app. */
async function throughGoogle(name: string, app?: string): Promise<URL> {
  google.profile = { sub: `g-${name}-${tag}`, email: `${name}-${tag}@google.example` };
  const data = new FormData();
  if (app) data.set("app", app);
  const state = new URL(await sentTo(startSignIn(data))).searchParams.get("state");
  const headers = { cookie: cookieHeader(), accept: "text/html", "sec-fetch-mode": "navigate" };
  const reply = await callback(new NextRequest(`${SITE}/api/auth/callback/google?code=ok&state=${state}`, { headers }));
  keep(cookiesOf(reply));
  return new URL(reply.headers.get("location") ?? "about:blank", SITE);
}
async function addPasskey(lies?: Parameters<ReturnType<typeof device>["create"]>[1]) {
  const phone = device(SITE);
  const started = await startPasskey();
  if (!("options" in started)) throw new Error(started.problem);
  return { phone, saved: await savePasskey(phone.create(started.options, lies)), options: started.options };
}
async function usePasskey(phone: ReturnType<typeof device>, to: Parameters<typeof finishPasskeySignIn>[1] = {}, lies?: Parameters<typeof phone.use>[1]) {
  const started = await startPasskeySignIn();
  if (!("options" in started)) return started;
  return finishPasskeySignIn(phone.use(started.options, lies), to);
}
const me = async () => (await visitor())?.id ?? "";
const block = (id: string, blockedAt: Date | null = new Date()) => db().user.upsert({ where: { id }, create: { id, blockedAt }, update: { blockedAt } });
const age = (userId: string) => db().authSession.updateMany({ where: { userId }, data: { createdAt: new Date(Date.now() - 86_400_000 - 1000) } });

describe("passkeys", () => {
  it("are added after Google and then sign in the same person, without Google", async () => {
    await throughGoogle("ann");
    const id = await me();
    const { phone, saved, options } = await addPasskey();
    expect(saved).toEqual({ id: expect.any(String), name: "Passkey" });
    expect(options.rp).toEqual({ name: "TapTrail", id: "localhost" });
    expect(options.authenticatorSelection).toMatchObject({ residentKey: "required", userVerification: "required" });

    jar.clear();
    expect(await me()).toBe("");
    expect(await usePasskey(phone)).toEqual({ url: START });
    expect([await me(), jar.get(HINT_COOKIE)]).toEqual([id, "1"]);
    expect(await db().authSession.findFirst({ where: { userId: id }, orderBy: { createdAt: "desc" } })).toMatchObject({ ipAddress: null, userAgent: null });
    jar.clear();
    expect(await usePasskey(phone, { next: "/dashboard/links?tag=a" })).toEqual({ url: "/dashboard/links?tag=a" });
    jar.clear();
    expect(await usePasskey(phone, { next: "//other.example" })).toEqual({ url: START });
  });

  it("never make an account", async () => {
    const before = await db().authUser.count({ where: { email: { endsWith: `-${tag}@google.example` } } });
    expect(await usePasskey(device(SITE))).toEqual({ problem: "unknown" });
    expect(await startPasskey().catch((error: { to?: string }) => error.to)).toBe("/sign-in");
    expect([await me(), jar.has(HINT_COOKIE), noted]).toEqual(["", false, ["passkeyFailed"]]);
    expect(await db().authUser.count({ where: { email: { endsWith: `-${tag}@google.example` } } })).toBe(before);
  });

  it("are refused from another site, without a fingerprint or PIN, with a wrong signature and a second time", async () => {
    await throughGoogle("bob");
    const { phone } = await addPasskey();
    jar.clear();
    expect(await usePasskey(phone, {}, { origin: "https://evil.example" })).toEqual({ problem: "failed" });
    expect(await usePasskey(phone, {}, { host: "evil.example" })).toEqual({ problem: "failed" });
    expect(await usePasskey(phone, {}, { verified: false })).toEqual({ problem: "failed" });
    const forged = await startPasskeySignIn();
    if (!("options" in forged)) throw new Error("no options");
    expect(await finishPasskeySignIn({ ...device(SITE).use(forged.options), id: phone.id, rawId: phone.id }, {})).toEqual({ problem: "failed" });
    expect(await me()).toBe("");

    const started = await startPasskeySignIn();
    if (!("options" in started)) throw new Error("no options");
    const answer = phone.use(started.options);
    const cookies = new Map(jar);
    expect(await finishPasskeySignIn(answer, {})).toEqual({ url: START });
    jar.clear();
    for (const [name, value] of cookies) jar.set(name, value);
    expect(await finishPasskeySignIn(answer, {})).toEqual({ problem: "expired" });
    jar.clear();
    expect(await finishPasskeySignIn(answer, {})).toEqual({ problem: "expired" });
    expect(await finishPasskeySignIn({ nonsense: true } as never, {})).toEqual({ problem: "failed" });
    expect(await me()).toBe("");
  });

  it("cannot be added from another site or without a fingerprint or PIN", async () => {
    await throughGoogle("cat");
    const id = await me();
    for (const lie of [{ origin: "https://evil.example" }, { host: "evil.example" }, { verified: false }]) expect((await addPasskey(lie)).saved).toEqual({ problem: "failed" });
    expect(await listPasskeys(id)).toEqual([]);
  });

  it("change only within a day after signing in", async () => {
    await throughGoogle("dan");
    const id = await me();
    const { phone, saved } = await addPasskey();
    const key = "id" in saved ? saved.id : "";
    const early = await startPasskey();
    await age(id);
    const again = { problem: "again" };
    expect([await startPasskey(), await renamePasskey(key, "New"), await removePasskey(key)]).toEqual([again, again, again]);
    // Begun in time and finished too late.
    if ("options" in early) expect(await savePasskey(device(SITE).create(early.options))).toEqual(again);
    expect(await listPasskeys(id)).toMatchObject([{ id: key, name: "Passkey" }]);
    // Signing in with the passkey counts as a fresh sign-in.
    expect(await usePasskey(phone)).toEqual({ url: START });
    expect(await renamePasskey(key, "  My \n phone ")).toEqual({ ok: true });
    expect(await listPasskeys(id)).toMatchObject([{ name: "My phone" }]);
    expect([await renamePasskey(key, "  "), await renamePasskey(key, "x".repeat(61))]).toEqual([{ problem: "name" }, { problem: "name" }]);
  });

  it("belong to one person, and are erased when removed", async () => {
    await throughGoogle("eve");
    const eve = await me();
    const { phone, saved } = await addPasskey();
    const key = "id" in saved ? saved.id : "";
    jar.clear();
    await throughGoogle("fay");
    expect(await renamePasskey(key, "Mine")).toEqual({ problem: "gone" });
    expect(await removePasskey(key)).toEqual({ ok: true });
    expect(await listPasskeys(eve)).toMatchObject([{ id: key, name: "Passkey" }]);
    // The same passkey cannot belong to a second account.
    const started = await startPasskey();
    if ("options" in started) expect(await savePasskey(phone.create(started.options))).toEqual({ problem: "failed" });

    jar.clear();
    await usePasskey(phone);
    expect(await me()).toBe(eve);
    expect(await removePasskey(key)).toEqual({ ok: true });
    expect(await db().authPasskey.count({ where: { id: key } })).toBe(0);
    jar.clear();
    expect(await usePasskey(phone)).toEqual({ problem: "unknown" });
  });

  it("have limits", async () => {
    await throughGoogle("gil");
    const id = await me();
    limits.blocked.add("passkeyChange").add("passkey");
    expect([await startPasskey(), await startPasskeySignIn()]).toEqual([{ problem: "busy" }, { problem: "busy" }]);
    limits.blocked.clear();
    const row = { userId: id, publicKey: "x", counter: 0, deviceType: "singleDevice", backedUp: false };
    await db().authPasskey.createMany({ data: Array.from({ length: PASSKEYS_MAX }, (_, at) => ({ ...row, id: `${tag}${at}`, credentialID: `${tag}${at}` })) });
    expect(await startPasskey()).toEqual({ problem: "full" });
    // What an admin does when somebody else was in the account.
    expect(await db().$transaction((tx) => closeAll(tx, id))).toBe(PASSKEYS_MAX);
    expect(await listPasskeys(id)).toEqual([]);
  });
});

describe("blocked people", () => {
  it("can sign in both ways, reach only one page, and delete their account", async () => {
    await throughGoogle("hal");
    const id = await me();
    gone.push(id);
    const { phone } = await addPasskey();
    await block(id);

    // At once, also in the session that was open already.
    const nothing = async () => {
      expect(await currentUserId()).toBeNull();
      expect((await exportCsv(new NextRequest(`${SITE}/api/export`))).status).toBe(401);
      const some = "0197f000-0000-7000-8000-000000000000";
      const key = new FormData();
      key.set("name", "k");
      const refused = [() => requireUserId(), () => turnOffLinks([some]), () => deleteLinks([some]), () => createKey({}, key), () => startPasskey(), () => renamePasskey("a", "b"), () => removePasskey("a")];
      for (const work of refused) {
        expect(await sentTo(work())).toBe(CLOSED_PAGE);
      }
    };
    await nothing();
    jar.clear();
    expect((await throughGoogle("hal")).pathname).toBe(START);
    expect(await visitor()).toMatchObject({ id, closed: "blocked" });
    await nothing();
    jar.clear();
    expect(await usePasskey(phone)).toEqual({ url: START });
    await nothing();

    await age(id);
    expect(await deleteAccount()).toMatchObject({ signInAgain: true });
    await usePasskey(phone);
    expect(await sentTo(deleteAccount())).toBe("/");
    expect([await db().authUser.count({ where: { id } }), await db().authPasskey.count({ where: { userId: id } })]).toEqual([0, 0]);
    expect(await db().user.findUnique({ where: { id } })).toMatchObject({ blockedAt: expect.any(Date), deletedAt: expect.any(Date) });
    expect(await usePasskey(phone)).toEqual({ problem: "unknown" });
  });

  it("can sign out, here and everywhere, and are free again once unblocked", async () => {
    await throughGoogle("ida");
    const id = await me();
    await block(id);
    expect(await sentTo(signOut())).toBe("/");
    expect(await me()).toBe("");
    await throughGoogle("ida");
    expect(await sentTo(signOutEverywhere())).toBe("/");
    expect(await db().authSession.count({ where: { userId: id } })).toBe(0);
    await throughGoogle("ida");
    await block(id, null);
    expect(await requireUserId()).toBe(id);
  });

  it("whose deletion stopped halfway only see that page too", async () => {
    await throughGoogle("jan");
    const id = await me();
    await db().user.upsert({ where: { id }, create: { id, deletedAt: new Date() }, update: { deletedAt: new Date() } });
    expect(await visitor()).toMatchObject({ closed: "deleted" });
    expect(await sentTo(requireUserId())).toBe(CLOSED_PAGE);
    expect(await sentTo(deleteAccount())).toBe("/");
    gone.push(id);
  });
});

describe("an app that signs in", () => {
  type Json = Record<string, unknown>;
  const post = (path: string, type: string, body: string) => new Request(`${SITE}/api/auth/oauth2/${path}`, { method: "POST", headers: { "content-type": type }, body });
  const token = async (body: Record<string, string>) => {
    const reply = await exchange(post("token", "application/x-www-form-urlencoded", new URLSearchParams(body).toString()));
    return { status: reply.status, body: (await reply.json()) as Json };
  };
  const verifier = randomBytes(32).toString("base64url");
  async function ask() {
    const client = (await (
      await register(post("register", "application/json", JSON.stringify({ client_name: "Test helper", redirect_uris: [BACK], grant_types: ["authorization_code", "refresh_token"], token_endpoint_auth_method: "none" })))
    ).json()) as Json;
    const id = String(client.client_id);
    clients.push(id);
    const query = new URLSearchParams({ response_type: "code", client_id: id, redirect_uri: BACK, state: "s", code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256" });
    const visit = async () => {
      const reply = await authorize(new Request(`${SITE}/api/auth/oauth2/authorize?${query}`, { headers: { cookie: cookieHeader(), accept: "text/html", "sec-fetch-mode": "navigate" } }));
      return new URL(reply.headers.get("location") ?? "about:blank", SITE);
    };
    return { id, visit };
  }
  const callTool = async (bearer: unknown) =>
    (
      await withAccount(
        new Request(`${SITE}/api/mcp`, {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${String(bearer)}` },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "list_links", arguments: {} } }),
        }),
        answerMcp,
      )
    ).status;

  it("goes on after a passkey as after Google, and stops completely for blocked people", async () => {
    await throughGoogle("kim");
    const person = await me();
    const { phone } = await addPasskey();
    jar.clear();
    const { id, visit } = await ask();
    const page = await visit();
    expect(page.pathname).toBe("/sign-in");
    const app = appQuery(page.searchParams) ?? "";
    const next = await usePasskey(phone, { app });
    if (!("url" in next)) throw new Error(next.problem);
    const question = new URL(next.url);
    expect([question.origin, question.pathname]).toEqual([SITE, "/sign-in/allow"]);

    const form = new FormData();
    form.set("query", appQuery(question.searchParams) ?? "");
    form.set("person", person);
    form.set("answer", "allow");
    const code = new URL((await answerApp({}, form)).url ?? "about:blank").searchParams.get("code") ?? "";
    const first = await token({ grant_type: "authorization_code", client_id: id, code, code_verifier: verifier, redirect_uri: BACK });
    expect([first.status, await callTool(first.body.access_token)]).toEqual([200, 200]);

    await block(person);
    expect(await callTool(first.body.access_token)).toBe(403);
    const renew = () => token({ grant_type: "refresh_token", client_id: id, refresh_token: String(first.body.refresh_token) });
    expect(await renew()).toMatchObject({ status: 403, body: { error: "access_denied" } });
    expect((await visit()).pathname).toBe(CLOSED_PAGE);
    expect(await sentTo(answerApp({}, form))).toBe(CLOSED_PAGE);

    // A new sign-in in the middle of the app's request: whatever comes back gives no token.
    jar.clear();
    const later = await usePasskey(phone, { app: appQuery((await visit()).searchParams) ?? "" });
    const got = "url" in later ? new URL(later.url).searchParams.get("code") : null;
    if (got) expect((await token({ grant_type: "authorization_code", client_id: id, code: got, code_verifier: verifier, redirect_uri: BACK })).status).toBe(403);

    // Unblocked, the app works as before.
    await block(person, null);
    const again = await renew();
    expect([again.status, await callTool(again.body.access_token)]).toEqual([200, 200]);
  });
});
