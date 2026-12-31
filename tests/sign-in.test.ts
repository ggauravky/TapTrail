import { readFileSync } from "node:fs";
import type { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pages } from "@/lib/pages";
import { signInError } from "@/lib/sign-in/errors";
import { HINT_COOKIE, isSessionCookie, safeNext, saysSignedIn, signInPath, START } from "@/lib/sign-in/paths";

describe("the way back after signing in", () => {
  it.each(["/dashboard", "/dashboard/links", "/dashboard/analytics?days=30", "/dashboard/links/0190-ab/qr?a=b&c=d%20e"])("keeps %s", (path) =>
    expect(safeNext(path)).toBe(path));

  it.each([
    "https://evil.example/dashboard",
    "//evil.example/dashboard",
    "/\\evil.example",
    "/dashboard\\..\\..\\evil",
    "/dashboard/../../admin",
    "/dashboard/..//evil.example",
    "/dashboard@evil.example",
    "/dashboard.evil.example",
    "/dashboardx",
    "/dashboard?next=https://evil.example",
    "/dash\tboard",
    "\n//evil.example",
    " /dashboard",
    "javascript:alert(1)",
    "/admin",
    "/api/export",
    START,
    "",
    `/dashboard/${"a".repeat(400)}`,
    null,
    undefined,
    ["/dashboard"],
  ])("refuses %j", (path) => expect(safeNext(path)).toBeNull());

  it("is only named when it is not where people land anyway", () => {
    expect(signInPath("/dashboard/links?a=1")).toBe("/sign-in?next=%2Fdashboard%2Flinks%3Fa%3D1");
    for (const path of ["/dashboard", "//evil.example", START, null]) expect(signInPath(path)).toBe("/sign-in");
  });
});

describe("what went wrong", () => {
  it("is said in our own words, never in those from the address", () => {
    expect(signInError(null)).toBeNull();
    expect(signInError("access_denied")).toMatch(/left Google/);
    expect(signInError("state_mismatch")).toBe(signInError("please_restart_the_process"));
    const other = signInError("unknown");
    for (const code of ["constructor", "__proto__", "<b>hi</b>"]) expect(signInError(code)).toBe(other);
  });
});

describe("cookies", () => {
  it("tell a session from other cookies", () => {
    for (const name of ["taptrail.session_token", "__Secure-taptrail.session_token"]) expect(isSessionCookie(name)).toBe(true);
    for (const name of ["taptrail.state", "session_token", "__session", HINT_COOKIE]) expect(isSessionCookie(name)).toBe(false);
    expect(saysSignedIn(`a=b; ${HINT_COOKIE}=1`)).toBe(true);
    for (const cookies of ["", `${HINT_COOKIE}=0`, `x${HINT_COOKIE}=1`, "__client_uat=1"]) expect(saysSignedIn(cookies)).toBe(false);
  });
});

describe("the proxy", () => {
  const asked = vi.fn();
  /** What the session cookie stands for. */
  let user: string | null | Error = null;
  beforeEach(() => {
    vi.resetModules();
    asked.mockClear();
    user = null;
    vi.doMock("@/lib/auth", () => ({
      userOf: async () => {
        asked();
        if (user instanceof Error) throw user;
        return user && { id: user };
      },
    }));
    vi.doMock("@/lib/errors", () => ({ reportError: async () => {} }));
    vi.doMock("@/lib/admin/access", () => ({ adminEmail: async (id: string) => (id === "admin" ? "a@example.com" : null) }));
    vi.doMock("@/lib/env", () => ({ env: () => ({ NEXT_PUBLIC_APP_URL: "https://tap.example" }) }));
  });
  afterEach(() => {
    for (const name of ["auth", "errors", "admin/access", "env"]) vi.doUnmock(`@/lib/${name}`);
    vi.resetModules();
  });

  async function visit(path: string, { cookie = "", method = "GET" } = {}) {
    const { default: proxy } = await import("@/proxy");
    const { NextRequest: Request } = await import("next/server");
    const request: NextRequest = new Request(`https://tap.example${path}`, { method, headers: { host: "tap.example", ...(cookie && { cookie }) } });
    const reply = await proxy(request);
    const to = reply.headers.get("location");
    return { status: reply.status, to: to && to.replace("https://tap.example", ""), reply };
  }
  const session = "__Secure-taptrail.session_token=x";

  it("never looks at the session for public pages", async () => {
    user = "user";
    for (const { path } of Object.values(pages)) expect([path, (await visit(path, { cookie: session })).status]).toEqual([path, 200]);
    expect(asked).not.toHaveBeenCalled();
  });

  it("sends people without a session to sign-in, with the way back, and forgets the hint", async () => {
    expect((await visit("/dashboard")).to).toBe("/sign-in");
    const { to, reply } = await visit("/dashboard/links?tag=a", { cookie: `${HINT_COOKIE}=1` });
    expect(to).toBe("/sign-in?next=%2Fdashboard%2Flinks%3Ftag%3Da");
    expect(reply.headers.get("cache-control")).toBe("no-store");
    expect(reply.headers.getSetCookie().join()).toMatch(new RegExp(`${HINT_COOKIE}=;.*(1970|Max-Age=0)`));
    expect((await visit("/dashboard", { method: "POST" })).to).toBeNull();
    expect(asked).not.toHaveBeenCalled();
  });

  it("sends people with a good session on from sign-in, and nobody else, so it cannot loop", async () => {
    for (const path of ["/sign-in", "/sign-up"]) {
      user = "user";
      expect((await visit(path, { cookie: session })).to).toBe(START);
      expect((await visit(`${path}?next=/dashboard/links`, { cookie: session })).to).toBe("/dashboard/links");
      expect((await visit(`${path}?next=//evil.example`, { cookie: session })).to).toBe(START);
      expect((await visit(`${path}?error=access_denied`, { cookie: session })).to).toBeNull();
      // Signed in by the first of two answers, or by the one before a reload. Nothing went wrong for them.
      for (const error of ["state_mismatch", "please_restart_the_process", "invalid_code"]) {
        expect((await visit(`${path}?next=/dashboard/links&error=${error}`, { cookie: session })).to).toBe("/dashboard/links");
        expect((await visit(`${path}?error=${error}`)).to).toBeNull();
      }
      expect((await visit(path)).to).toBeNull();
      // A session that ended elsewhere: the dashboard sends it here, so it has to stay here.
      user = null;
      expect((await visit(path, { cookie: session })).to).toBeNull();
      user = new Error("no database");
      expect((await visit(path, { cookie: session })).to).toBeNull();
    }
  });

  it("shows the admin pages to admins only", async () => {
    for (const path of ["/admin", "/admin/users", "/ADMIN"]) {
      expect((await visit(path)).status).toBe(404);
      user = "user";
      expect((await visit(path, { cookie: session })).status).toBe(404);
      user = null;
      expect((await visit(path, { cookie: session })).status).toBe(404);
      user = "admin";
      expect((await visit(path, { cookie: session })).status).toBe(200);
      expect((await visit(path)).status).toBe(404);
    }
  });
});

describe("the migration for Better Auth", () => {
  const sql = readFileSync("prisma/migrations/20261231090000_better_auth/migration.sql", "utf8");

  it("only adds tables of its own", () => {
    const touched = [...sql.matchAll(/^(?:ALTER|CREATE) TABLE "(\w+)"/gm)].map((match) => match[1]);
    expect(new Set(touched).size).toBe(12);
    expect(touched.filter((name) => !/^(?:Auth|Oauth)[A-Z]/.test(name))).toEqual([]);
    expect(sql).not.toMatch(/\b(?:DROP|RENAME|TRUNCATE|UPDATE "|DELETE FROM|INSERT)\b/);
  });
});
