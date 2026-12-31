import { afterAll, describe, expect, it, vi } from "vitest";
import { cookiesOf, fakeGoogle } from "./google-kit";

vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));

import { NextRequest } from "next/server";
import { GET as callback } from "@/app/api/auth/callback/google/route";
import { userOf } from "@/lib/auth";
import { db } from "@/lib/db";
import { identity } from "@/lib/identity";
import { START } from "@/lib/sign-in/paths";

const SITE = "http://localhost:3000";
const tag = Math.random().toString(36).slice(2, 10);
const domain = `@load-${tag}.example`;
const google = fakeGoogle(SITE);
const people = (count: number, name: string) => Array.from({ length: count }, (_, index) => ({ sub: `${tag}${name}${index}`, email: `${name}${index}${domain}` }));

afterAll(async () => {
  await db().authUser.deleteMany({ where: { email: { endsWith: domain } } });
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function start(who: { sub: string; email: string }) {
  const reply = await identity().api.signInSocial({
    body: { provider: "google", callbackURL: START, errorCallbackURL: "/sign-in" },
    headers: new Headers(),
    asResponse: true,
  });
  const { url } = (await reply.json()) as { url: string };
  const code = crypto.randomUUID();
  google.codes.set(code, who);
  return { state: new URL(url).searchParams.get("state")!, cookie: cookiesOf(reply), code };
}
const finish = ({ state, cookie, code }: Awaited<ReturnType<typeof start>>) =>
  callback(new NextRequest(`${SITE}/api/auth/callback/google?code=${code}&state=${state}`, { headers: { cookie } }));
const signIn = async (who: { sub: string; email: string }) => finish(await start(who));

/** Where each answer leads, counted. */
const ends = (replies: Response[]) => {
  const found: Record<string, number> = {};
  for (const reply of replies) {
    const to = reply.headers.get("location")?.replace(SITE, "") ?? String(reply.status);
    found[to] = (found[to] ?? 0) + 1;
  }
  return found;
};

describe("many people at once", { timeout: 60_000 }, () => {
  it("signs up 100 new people, each with one account, and signs all of them in again", async () => {
    const crowd = people(100, "new");
    const first = await Promise.all(crowd.map(signIn));
    const again = await Promise.all(crowd.map(signIn));
    expect(ends(first)).toEqual({ [START]: 100 });
    expect(ends(again)).toEqual({ [START]: 100 });
    const mine = { email: { startsWith: "new", endsWith: domain } };
    expect(await db().authUser.count({ where: mine })).toBe(100);
    expect(await db().authAccount.count({ where: { authuser: mine } })).toBe(100);
    // Everyone is themselves, not a neighbour.
    const who = await Promise.all(again.map((reply) => userOf(new Headers({ cookie: cookiesOf(reply) }))));
    expect(who.map((user) => user?.email)).toEqual(crowd.map(({ email }) => email));
  });

  it("makes one account when a new person signs in from several tabs at once", async () => {
    for (const who of people(5, "tabs")) {
      const visits = await Promise.all(Array.from({ length: 6 }, () => start(who)));
      const replies = await Promise.all(visits.map(finish));
      expect(ends(replies)).toEqual({ [START]: 6 });
      expect(await db().authAccount.count({ where: { authuser: { email: who.email } } })).toBe(1);
    }
  });

  it("connects one Google account when an imported person arrives twice at once", async () => {
    for (const who of people(5, "old")) {
      await db().authUser.create({ data: { id: `user_${who.sub}`, name: "", email: who.email, emailVerified: true } });
      const visits = await Promise.all(Array.from({ length: 6 }, () => start(who)));
      const replies = await Promise.all(visits.map(finish));
      expect(ends(replies)).toEqual({ [START]: 6 });
      expect(await db().authAccount.findMany({ where: { accountId: who.sub }, select: { userId: true } })).toEqual([{ userId: `user_${who.sub}` }]);
    }
  });

  it("never gives an account to another Google account that says the same email at the same time", async () => {
    const [first] = people(1, "same");
    const visits = [await start(first), await start({ ...first, sub: `${first.sub}-other` })];
    const replies = await Promise.all(visits.map(finish));
    expect(ends(replies)).toEqual({ [START]: 1, "/sign-in?error=unable_to_create_user": 1 });
    expect(await db().authAccount.count({ where: { authuser: { email: first.email } } })).toBe(1);
  });

  it("uses an answer of Google only once, even when it arrives twice at the same time", async () => {
    const [who] = people(1, "twice");
    const visit = await start(who);
    const replies = await Promise.all([finish(visit), finish(visit), finish(visit)]);
    expect(replies.filter((reply) => cookiesOf(reply).includes("session_token"))).toHaveLength(1);
    expect(await db().authSession.count({ where: { authuser: { email: who.email } } })).toBe(1);
  });
});
