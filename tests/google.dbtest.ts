import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));

import { NextRequest } from "next/server";
import { GET as open } from "@/app/[code]/route";
import { GET as callback } from "@/app/api/auth/callback/google/route";
import { userOf } from "@/lib/auth";
import { db } from "@/lib/db";
import { identity } from "@/lib/identity";
import { randomCode } from "@/lib/links/code";
import { HINT_COOKIE, START } from "@/lib/sign-in/paths";

const SITE = "http://localhost:3000";
const tag = Math.random().toString(36).slice(2, 10);
const mail = (name: string) => `${name}-${tag}@google.example`;

/** Google's answer for the next visit. */
type Profile = { sub: string; email: string; email_verified?: boolean; name?: string };
let profile: Profile;
const real = globalThis.fetch;
let key: Awaited<ReturnType<typeof generateKeyPair>>;

beforeAll(async () => {
  vi.stubEnv("NEXT_PUBLIC_APP_URL", SITE);
  vi.stubEnv("BETTER_AUTH_SECRET", "a-secret-for-this-test-only-0123456789");
  vi.stubEnv("GOOGLE_CLIENT_ID", "client.example");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "not-a-secret");
  key = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(key.publicKey)), kid: "k", alg: "RS256", use: "sig" };
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.startsWith("https://www.googleapis.com/oauth2/v3/certs")) return Response.json({ keys: [jwk] });
    if (!url.startsWith("https://oauth2.googleapis.com/token")) return real(input, init);
    const idToken = await new SignJWT({ email_verified: true, name: "Test Person", picture: "https://x.example/p.png", ...profile })
      .setProtectedHeader({ alg: "RS256", kid: "k" })
      .setIssuer("https://accounts.google.com")
      .setAudience("client.example")
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(key.privateKey);
    return Response.json({ access_token: "google-access", refresh_token: "google-refresh", id_token: idToken, token_type: "Bearer", expires_in: 3600, scope: "openid email profile" });
  });
});
afterAll(async () => {
  const people = await db().authUser.findMany({ where: { email: { endsWith: `-${tag}@google.example` } }, select: { id: true } });
  const ids = [...people.map(({ id }) => id), ...made];
  await db().authUser.deleteMany({ where: { id: { in: ids } } });
  await db().link.deleteMany({ where: { ownerId: { in: ids } } });
  await db().user.deleteMany({ where: { id: { in: ids } } });
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const cookiesOf = (reply: Response) =>
  reply.headers.getSetCookie().filter((cookie) => !/max-age=0\b/i.test(cookie)).map((cookie) => cookie.split(";")[0]).join("; ");

async function start(callbackURL = START) {
  const reply = await identity().api.signInSocial({
    body: { provider: "google", callbackURL, errorCallbackURL: "/sign-in" },
    headers: new Headers({ "x-forwarded-for": "203.0.113.9", "user-agent": "test-agent" }),
    asResponse: true,
  });
  const { url } = (await reply.json()) as { url: string };
  return { url: new URL(url), cookie: cookiesOf(reply) };
}
const back = (state: string, cookie: string, more = "code=ok") =>
  callback(new NextRequest(`${SITE}/api/auth/callback/google?${more}&state=${state}`, { headers: { cookie, "x-forwarded-for": "203.0.113.9", "user-agent": "test-agent" } }));

async function signIn(who: Profile, to?: string) {
  profile = who;
  const { url, cookie } = await start(to);
  const reply = await back(url.searchParams.get("state")!, cookie);
  const session = cookiesOf(reply);
  return { to: reply.headers.get("location"), reply, cookie: session, user: await userOf(new Headers({ cookie: session })) };
}

const made: string[] = [];
/** Someone as the import leaves them, with one link. */
async function imported(name: string, { verified = true, google = "" } = {}) {
  const id = `user_test${name}${tag}`;
  made.push(id);
  await db().authUser.create({ data: { id, name: "Old Name", email: mail(name), emailVerified: verified } });
  if (google) await db().authAccount.create({ data: { id: `a-${id}`, userId: id, providerId: "google", accountId: google } });
  await db().user.create({ data: { id } });
  const link = await db().link.create({ data: { ownerId: id, code: randomCode(), destination: "https://example.com/", host: "example.com" }, select: { code: true } });
  return { id, code: link.code };
}

beforeEach(() => void (profile = { sub: "", email: "" }));

describe("signing in with Google", () => {
  it("asks which account, for the name and email only, with PKCE and our address", async () => {
    const { url } = await start();
    expect(url.origin).toBe("https://accounts.google.com");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      prompt: "select_account",
      code_challenge_method: "S256",
      redirect_uri: `${SITE}/api/auth/callback/google`,
    });
    expect(url.searchParams.get("scope")!.split(" ").sort()).toEqual(["email", "openid", "profile"]);
    expect(url.searchParams.has("access_type")).toBe(false);
  });

  it("gives someone who used Google before the same account, even after a change of email", async () => {
    const { id } = await imported("known", { google: `g-known-${tag}` });
    const { to, user } = await signIn({ sub: `g-known-${tag}`, email: mail("changed") }, "/dashboard/links");
    expect(to).toBe("/dashboard/links");
    expect(user).toMatchObject({ id, email: mail("known") });
  });

  it("gives someone who used an email code the account of the same verified email, and remembers Google", async () => {
    const { id } = await imported("code");
    const who = { sub: `g-code-${tag}`, email: mail("code").toUpperCase() };
    expect((await signIn(who)).user).toMatchObject({ id });
    expect((await signIn(who)).user).toMatchObject({ id });
    expect(await db().authAccount.count({ where: { userId: id } })).toBe(1);
  });

  it("never connects by an email that either side has not verified", async () => {
    const google = await imported("unsure");
    const ours = await imported("ourside", { verified: false });
    for (const [name, email_verified, { id }] of [["unsure", false, google], ["ourside", true, ours]] as const) {
      const { to, user, cookie } = await signIn({ sub: `g-${name}-${tag}`, email: mail(name), email_verified });
      expect(new URL(to!, SITE).searchParams.get("error")).toBe("account_not_linked");
      expect(user).toBeNull();
      expect(cookie).not.toContain(HINT_COOKIE);
      expect(await db().authAccount.count({ where: { userId: id } })).toBe(0);
    }
  });

  it("makes a new, empty account for an unknown email and joins it with nothing", async () => {
    const { id } = await imported("someone");
    const { user, cookie } = await signIn({ sub: `g-new-${tag}`, email: mail("someone.else"), name: "New Person" });
    expect(user?.id).toMatch(/^user_[A-Za-z0-9]{27}$/);
    expect(user?.id).not.toBe(id);
    expect(user).toMatchObject({ email: mail("someone.else"), name: "New Person" });
    expect(cookie).toContain(`${HINT_COOKIE}=1`);
    expect(await db().link.count({ where: { ownerId: user!.id } })).toBe(0);
  });

  it("keeps no token of Google, no IP address and no browser name", async () => {
    const { user } = await signIn({ sub: `g-private-${tag}`, email: mail("private") });
    const account = await db().authAccount.findFirstOrThrow({ where: { userId: user!.id } });
    expect(account).toMatchObject({ accessToken: null, refreshToken: null, idToken: null });
    expect(await db().authSession.findFirstOrThrow({ where: { userId: user!.id } })).toMatchObject({ ipAddress: null, userAgent: null });
  });

  it("sets a cookie that scripts cannot read and other sites cannot send along", async () => {
    const { reply } = await signIn({ sub: `g-cookie-${tag}`, email: mail("cookie") });
    const cookie = reply.headers.getSetCookie().find((entry) => entry.startsWith("taptrail.session_token="));
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Max-Age=2592000/i);
  });

  it("refuses an answer from another browser, a used one, and one that Google did not give", async () => {
    profile = { sub: `g-thief-${tag}`, email: mail("thief") };
    const { url, cookie } = await start();
    const state = url.searchParams.get("state")!;
    const wrong = [await back(state, ""), await back("made-up", cookie), await back(state, cookie, "error=access_denied")];
    for (const reply of wrong) {
      const to = new URL(reply.headers.get("location")!, SITE);
      expect([to.host, to.pathname, to.searchParams.has("error")]).toEqual(["localhost:3000", "/sign-in", true]);
    }
    const again = await start();
    const second = again.url.searchParams.get("state")!;
    expect((await back(second, again.cookie)).headers.get("location")).toBe(START);
    expect((await back(second, again.cookie)).headers.get("location")).toContain("error=");
  });

  it("never sends people to another site afterwards", async () => {
    for (const to of ["https://evil.example/", "//evil.example"]) {
      const reply = await identity().handler(
        new Request(`${SITE}/api/auth/sign-in/social`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: SITE },
          body: JSON.stringify({ provider: "google", callbackURL: to }),
        }),
      );
      expect(reply.status).toBe(403);
    }
  });
});

describe("leaving", () => {
  it("ends the session at once, here or everywhere", async () => {
    const who = { sub: `g-out-${tag}`, email: mail("out") };
    const [one, two, three] = [await signIn(who), await signIn(who), await signIn(who)].map(({ cookie }) => new Headers({ cookie }));
    await identity().api.signOut({ headers: one });
    expect([await userOf(one), (await userOf(two))?.email]).toEqual([null, mail("out")]);
    await identity().api.revokeSessions({ headers: two });
    expect([await userOf(two), await userOf(three)]).toEqual([null, null]);
  });

  it("deletes the account only soon after signing in, stops its links and keeps them", async () => {
    const { id, code } = await imported("gone", { google: `g-gone-${tag}` });
    const who = { sub: `g-gone-${tag}`, email: mail("gone") };
    const visit = async () => (await open(new NextRequest(`${SITE}/${code}`, { headers: { "user-agent": "Mozilla/5.0 Chrome/140.0.0.0" } }), { params: Promise.resolve({ code }) })).status;
    const headers = new Headers({ cookie: (await signIn(who)).cookie });
    const session = { where: { userId: id } };
    await db().authSession.updateMany({ ...session, data: { createdAt: new Date(Date.now() - 2 * 86_400_000) } });
    await expect(identity().api.deleteUser({ body: {}, headers })).rejects.toMatchObject({ body: { code: "SESSION_EXPIRED" } });
    expect((await db().user.findUniqueOrThrow({ where: { id } })).deletedAt).toBeNull();

    await db().authSession.updateMany({ ...session, data: { createdAt: new Date() } });
    await identity().api.deleteUser({ body: {}, headers });
    expect(await visit()).toBe(404);
    expect(await userOf(headers)).toBeNull();
    expect(await db().authUser.count({ where: { id } })).toBe(0);
    expect(await db().authAccount.count({ where: { userId: id } })).toBe(0);
    expect((await db().user.findUniqueOrThrow({ where: { id } })).deletedAt).not.toBeNull();
    expect(await db().link.count({ where: { ownerId: id } })).toBe(1);

    // The same Google account starts again with nothing.
    const { user } = await signIn(who);
    expect(user?.id).not.toBe(id);
    expect(await db().link.count({ where: { ownerId: user!.id } })).toBe(0);
  });
});
