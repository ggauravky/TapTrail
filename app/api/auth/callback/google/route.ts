import type { NextRequest } from "next/server";
import { identity } from "@/lib/identity";
import { HINT_COOKIE, isSessionCookie, SESSION_DAYS } from "@/lib/sign-in/paths";

/**
 * Where Google sends people back to. The only address of Better Auth that is open:
 * signing in and out start on our server, in lib/sign-in/actions.ts, so its other
 * pages, such as those for passwords, do not exist here.
 */
export async function GET(request: NextRequest) {
  const reply = await identity().handler(request);
  const signedIn = reply.headers.getSetCookie().find((cookie) => isSessionCookie(cookie.slice(0, cookie.indexOf("="))));
  if (!signedIn || /max-age=0\b/i.test(signedIn)) return reply;
  const headers = new Headers(reply.headers);
  const secure = /;\s*secure\b/i.test(signedIn) ? "; Secure" : "";
  headers.append("Set-Cookie", `${HINT_COOKIE}=1; Path=/; Max-Age=${SESSION_DAYS * 86_400}; SameSite=Lax${secure}`);
  return new Response(reply.body, { status: reply.status, headers });
}
