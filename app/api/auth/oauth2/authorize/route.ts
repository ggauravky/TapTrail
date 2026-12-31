import { visitorOf } from "@/lib/auth";
import { identity } from "@/lib/identity";
import { completeRequest, showAppProblem } from "@/lib/mcp/sign-in-server";
import { CLOSED_PAGE, isSessionCookie } from "@/lib/sign-in/paths";

/** Where an app sends a person. It leads on to signing in, to the question whether they allow the app, or back to the app. */
export async function GET(request: Request): Promise<Response> {
  const holdsSession = (request.headers.get("cookie") ?? "").split(";").some((cookie) => isSessionCookie(cookie.split("=")[0].trim()));
  if (holdsSession && (await visitorOf(request.headers))?.closed) {
    return new Response(null, { status: 302, headers: { Location: CLOSED_PAGE, "Cache-Control": "no-store" } });
  }
  const url = completeRequest(request.url);
  return showAppProblem(await identity().handler(new Request(url, { headers: request.headers })), request.url);
}
