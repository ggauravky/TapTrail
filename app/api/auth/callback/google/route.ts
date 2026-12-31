import type { NextRequest } from "next/server";
import { reportError } from "@/lib/errors";
import { identity } from "@/lib/identity";
import { note } from "@/lib/security/events";
import { isPaused, signUpsPaused } from "@/lib/security/pauses";
import { SIGN_UPS_PAUSED, usedAlready } from "@/lib/sign-in/errors";
import { HINT_COOKIE, isSessionCookie, SESSION_DAYS } from "@/lib/sign-in/paths";

/**
 * Where Google sends people back to. The only address of Better Auth that is open:
 * signing in and out start on our server, in lib/sign-in/actions.ts, so its other
 * pages, such as those for passwords, do not exist here.
 */
export async function GET(request: NextRequest) {
  const paused = await isPaused("signUps").catch(async (error: unknown) => {
    await reportError("Sign-up switch", error);
    return false;
  });
  const reply = await signUpsPaused.run(paused, () => identity().handler(request));
  if (reply.status === 429) {
    note("signIn");
    return new Response(null, { status: 302, headers: { Location: "/sign-in?error=too_many", "Cache-Control": "no-store" } });
  }
  const problem = new URL(reply.headers.get("location") ?? "/", request.url).searchParams.get("error");
  // Leaving Google, a closed door and a reload are no faults.
  if (problem && problem !== "access_denied" && problem !== SIGN_UPS_PAUSED && (problem === "invalid_code" || !usedAlready(problem))) {
    note("signInFailed");
  }
  const signedIn = reply.headers.getSetCookie().find((cookie) => isSessionCookie(cookie.slice(0, cookie.indexOf("="))));
  if (!signedIn || /max-age=0\b/i.test(signedIn)) return reply;
  const headers = new Headers(reply.headers);
  const secure = /;\s*secure\b/i.test(signedIn) ? "; Secure" : "";
  headers.append("Set-Cookie", `${HINT_COOKIE}=1; Path=/; Max-Age=${SESSION_DAYS * 86_400}; SameSite=Lax${secure}`);
  return new Response(reply.body, { status: reply.status, headers });
}
