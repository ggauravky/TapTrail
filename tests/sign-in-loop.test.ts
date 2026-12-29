import { afterEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";
import { inBackground, keepCount, problemPath, saysSignedIn, visitSignIn } from "@/lib/sign-in-loop";

const headers = (values: Record<string, string>) => new Headers(values);

describe("the parts", () => {
  it("knows a page load from a request of the router", () => {
    expect(inBackground(headers({ "sec-fetch-dest": "document" }))).toBe(false);
    expect(inBackground(headers({ "sec-fetch-dest": "iframe" }))).toBe(false);
    expect(inBackground(headers({ "sec-fetch-dest": "empty", accept: "*/*" }))).toBe(true);
    // Browsers from before 2023 do not say what a request is for.
    expect(inBackground(headers({ accept: "text/html,application/xhtml+xml" }))).toBe(false);
    expect(inBackground(headers({ accept: "*/*" }))).toBe(true);
  });

  it("reads from Clerk's cookie whether the browser holds a session", () => {
    expect(saysSignedIn("a=b; __client_uat=1798000000")).toBe(true);
    expect(saysSignedIn("__client_uat_Xy9=1798000000; a=b")).toBe(true);
    expect(saysSignedIn("__client_uat=0; __client_uat_Xy9=0")).toBe(false);
    expect(saysSignedIn("not__client_uat=1")).toBe(false);
    expect(saysSignedIn("")).toBe(false);
  });

  it("keeps Clerk's counter alive for slow rounds and leaves other cookies alone", () => {
    expect(keepCount("__clerk_redirect_count=1; SameSite=Lax; HttpOnly; Max-Age=2; Secure")).toBe(
      "__clerk_redirect_count=1; SameSite=Lax; HttpOnly; Max-Age=30; Secure",
    );
    const session = "__session=x; Path=/; Max-Age=2";
    expect(keepCount(session)).toBe(session);
  });

  it("stops at the fourth visit in half a minute, never for a person who comes back later", () => {
    let visits: string | null = null;
    const visit = (at: number) => {
      const now = visitSignIn(visits, at);
      visits = now.visits;
      return now.looping;
    };
    expect([0, 90, 180, 270].map((after) => visit(1_000_000 + after))).toEqual([false, false, false, true]);
    visits = null;
    expect([0, 20_000, 40_000, 60_000, 80_000].map((after) => visit(1_000_000 + after))).toEqual(Array(5).fill(false));
    expect(visitSignIn("rubbish,,9999999999999", 1_000_000)).toEqual({ visits: "1000000", looping: false });
  });
});

describe("the proxy", () => {
  afterEach(() => {
    vi.doUnmock("@clerk/nextjs/server");
    vi.resetModules();
  });

  type Visitor = { userId: string | null };
  const signedIn = "__client_uat=1798000000";
  const router = { "sec-fetch-dest": "empty", accept: "*/*" };

  /** The proxy with Clerk answering the way it does for this visitor. */
  async function ask(path: string, visitor: Visitor, given: Record<string, string>, clerkReply?: Response, method = "GET") {
    vi.resetModules();
    vi.doMock("@clerk/nextjs/server", () => ({
      clerkMiddleware: (handler: (auth: () => Promise<Visitor>, request: NextRequest) => Promise<Response | undefined>) =>
        async (request: NextRequest) => clerkReply ?? (await handler(async () => visitor, request)),
    }));
    vi.doMock("@/lib/admin/access", () => ({ adminEmail: async (id: string | null) => (id === "admin" ? "a@example.com" : null) }));
    vi.doMock("@/lib/env", () => ({ env: () => ({ NEXT_PUBLIC_APP_URL: "https://tap.example" }) }));
    const { default: proxy } = await import("@/proxy");
    const { NextRequest: Request } = await import("next/server");
    const request: NextRequest = new Request(`https://tap.example${path}`, { method, headers: { host: "tap.example", ...given } });
    return proxy(request, {} as Parameters<typeof proxy>[1]);
  }
  const out: Visitor = { userId: null };

  it("makes the router load the whole page when the session has to be renewed", async () => {
    for (const path of ["/dashboard", "/dashboard/links/1", "/dashboard/start", "/admin"]) {
      const reply = await ask(path, out, { ...router, cookie: signedIn });
      expect([path, reply?.status]).toEqual([path, 401]);
      expect(reply?.headers.get("cache-control")).toBe("no-store");
      // Any other kind of answer is what the router loads the whole page for.
      expect(reply?.headers.get("content-type")).toBeNull();
    }
  });

  it("changes nothing for everyone else", async () => {
    const document = { "sec-fetch-dest": "document", accept: "text/html" };
    expect(await ask("/dashboard", { userId: "user" }, { ...router, cookie: signedIn })).toBeUndefined();
    expect(await ask("/dashboard", out, router)).toBeUndefined();
    expect(await ask("/dashboard", out, { ...router, cookie: "__client_uat=0" })).toBeUndefined();
    expect(await ask("/dashboard", out, { ...document, cookie: signedIn })).toBeUndefined();
    expect(await ask("/dashboard", out, { ...router, cookie: signedIn }, undefined, "POST")).toBeUndefined();
    expect(await ask("/api/links", out, { ...router, cookie: signedIn })).toBeUndefined();
    expect(await ask("/sign-in", out, { ...router, cookie: signedIn })).toBeUndefined();
    expect((await ask("/admin", { userId: "user" }, { ...router, cookie: signedIn }))?.status).toBe(404);
  });

  it("ends the round with Clerk at the problem page when the browser keeps no cookies", async () => {
    const back = "/dashboard?__clerk_handshake_nonce=x";
    const reply = await ask(back, out, { "sec-fetch-dest": "document" });
    expect(reply?.headers.get("location")).toBe(`https://tap.example${problemPath}`);
    expect(await ask(back, out, { "sec-fetch-dest": "document", cookie: "__clerk_redirect_count=1" })).toBeUndefined();
    expect(await ask("/dashboard", out, { "sec-fetch-dest": "document" })).toBeUndefined();
  });

  it("passes all cookies of Clerk on, with a longer life for its counter only", async () => {
    const handshake = new Response(null, { status: 307, headers: { location: "https://clerk.example/v1/client/handshake" } });
    handshake.headers.append("set-cookie", "__session=; Path=/; Max-Age=0");
    handshake.headers.append("set-cookie", "__clerk_redirect_count=2; SameSite=Lax; HttpOnly; Max-Age=2");
    const reply = await ask("/dashboard", out, { "sec-fetch-dest": "document" }, handshake);
    expect(reply?.status).toBe(307);
    expect(reply?.headers.get("location")).toBe("https://clerk.example/v1/client/handshake");
    expect(reply?.headers.getSetCookie()).toEqual([
      "__session=; Path=/; Max-Age=0",
      "__clerk_redirect_count=2; SameSite=Lax; HttpOnly; Max-Age=30",
    ]);
  });

  it("never sends the problem page to Clerk", async () => {
    const reply = await ask(problemPath, out, { "sec-fetch-dest": "document" }, new Response(null, { status: 307 }));
    expect(reply?.headers.get("x-middleware-next")).toBe("1");
  });
});
