import "server-only";
import { reportError } from "@/lib/errors";
import { env } from "@/lib/env";
import { OPEN, resourceUrl } from "@/lib/mcp/oauth";
import { GRANTS, STAY } from "@/lib/mcp/scopes";
import { readBody } from "@/lib/security/body";
import { flooding } from "@/lib/security/flood";
import { clientNetwork } from "@/lib/security/network";
import { isPaused, PAUSED } from "@/lib/security/pauses";
import { allowed } from "@/lib/security/rate-limit";
import { visitorHash } from "@/lib/security/visitor";
import { ALLOW_PAGE } from "@/lib/sign-in/paths";

/** What surrounds Better Auth's addresses for apps. Better Auth itself does all checks and makes all tokens. */

/**
 * Fills in what many apps leave out. Without `resource` the token would be for
 * nobody in particular, and our own check would refuse it. Without `offline_access`
 * people would have to sign in again every hour. Permissions of other services,
 * such as "openid", are left out instead of stopping the app.
 */
export function completeRequest(address: string): URL {
  const url = new URL(address);
  const params = url.searchParams;
  if (!params.has("resource")) params.set("resource", resourceUrl());

  const asked = params.get("scope")?.split(" ").filter(Boolean) ?? [];
  const known = GRANTS.filter((scope) => asked.length === 0 || scope === STAY || asked.includes(scope));
  // An app that asks only for things we do not have gets Better Auth's refusal.
  if (known.length > 1) params.set("scope", known.join(" "));

  // Signing up and signing in are the same button here.
  const prompt = params.get("prompt");
  if (prompt) params.set("prompt", prompt.replace(/\bcreate\b/, "login"));
  return url;
}

/** Problems with the app itself get their own page. The sign-in page could only say that signing in did not work. */
export function showAppProblem(reply: Response, address: string): Response {
  const location = reply.headers.get("location");
  if (!location) return reply;
  const to = new URL(location, address);
  const error = to.searchParams.get("error");
  if (to.origin !== new URL(address).origin || to.pathname !== "/sign-in" || !error || to.searchParams.has("sig")) return reply;
  const headers = new Headers(reply.headers);
  headers.set("Location", `${ALLOW_PAGE}?${new URLSearchParams({ error })}`);
  return new Response(null, { status: 302, headers });
}

const refuse = (status: number, error: string, error_description: string, headers?: Record<string, string>) =>
  Response.json({ error, error_description }, { status, headers: { ...OPEN, ...headers } });

/** Without Redis apps can still connect: Better Auth has a limit of its own on each server. */
async function mayRegister(from: Headers): Promise<boolean> {
  try {
    return await allowed("register", visitorHash(env().VISITOR_HASH_SECRET, { scope: "register", day: "", ip: clientNetwork(from), agent: "" }));
  } catch (error) {
    await reportError("App registration limit", error);
    return true;
  }
}

const BODY_MAX = 16_384;
const BROKEN = "Something went wrong at TapTrail. Try again in a moment.";

/** Hands a request of an app, not of a person, to Better Auth. Cookies stay out, so any website may call these. */
export async function forApps(request: Request, step: "register" | "revoke" | "token"): Promise<Response> {
  try {
    if (flooding("apps", request.headers)) return refuse(429, "temporarily_unavailable", "Too many requests. Wait a minute.", { "Retry-After": "60" });
    if (step === "register" && (await isPaused("newApps"))) return refuse(503, "temporarily_unavailable", PAUSED.newApps);
    if (step === "register" && !(await mayRegister(request.headers))) {
      return refuse(429, "temporarily_unavailable", "Too many new apps from this network. Wait ten minutes.", { "Retry-After": "600" });
    }
    const body = (await readBody(request, BODY_MAX))?.toString("utf8") ?? null;
    if (body === null) return refuse(413, "invalid_request", "This request is too long.");
    const headers = new Headers(request.headers);
    for (const name of ["cookie", "origin", "referer", "content-length"]) headers.delete(name);
    const { identity } = await import("@/lib/identity");
    const reply = await identity().handler(new Request(request.url, { method: "POST", headers, body }));
    // The reason was reported in lib/identity.ts. Better Auth sends an empty page, which confuses apps.
    if (reply.status >= 500) return refuse(500, "server_error", BROKEN);
    const answer = new Headers(reply.headers);
    answer.delete("set-cookie");
    for (const [name, value] of Object.entries(OPEN)) answer.set(name, value);
    return new Response(reply.body, { status: reply.status, headers: answer });
  } catch (error) {
    await reportError("Sign-in server", error);
    return refuse(500, "server_error", BROKEN);
  }
}
