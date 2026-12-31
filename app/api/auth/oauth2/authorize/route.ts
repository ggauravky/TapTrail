import { identity } from "@/lib/identity";
import { completeRequest, showAppProblem } from "@/lib/mcp/sign-in-server";

/** Where an app sends a person. It leads on to signing in, to the question whether they allow the app, or back to the app. */
export async function GET(request: Request): Promise<Response> {
  const url = completeRequest(request.url);
  return showAppProblem(await identity().handler(new Request(url, { headers: request.headers })), request.url);
}
