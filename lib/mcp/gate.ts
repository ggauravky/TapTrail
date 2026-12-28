import "server-only";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { findCaller, type Caller } from "@/lib/keys/caller";
import { readKey } from "@/lib/keys/key";
import { countUse } from "@/lib/mcp/usage";
import { allowed } from "@/lib/security/rate-limit";
import { clientIp, utcDay, visitorHash } from "@/lib/security/visitor";

/** Ten long addresses in one message fit easily. */
const MAX_BYTES = 64 * 1024;

const HEADERS = { "Cache-Control": "private, no-store" };

/** An error an assistant can read out, in the shape that MCP expects. */
function refuse(status: number, message: string, headers: Record<string, string> = {}): Response {
  return Response.json(
    { jsonrpc: "2.0", id: null, error: { code: status === 500 ? -32603 : -32600, message } },
    { status, headers: { ...HEADERS, ...headers } },
  );
}

const page = () => `${env().NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/dashboard/assistants`;
const wait = { "Retry-After": "60" };

/** Browsers name the page that asks. Another website must not use a visitor's browser to get in here. */
function fromElsewhere(request: Request): boolean {
  const origin = request.headers.get("origin");
  return origin !== null && origin !== new URL(env().NEXT_PUBLIC_APP_URL).origin;
}

/** Reads no more than the limit, whatever the Content-Length says. Null means too long. */
async function readBody(request: Request): Promise<string | null> {
  if (Number(request.headers.get("content-length")) > MAX_BYTES) return null;
  const reader = (request.body as ReadableStream<Uint8Array> | null)?.getReader();
  if (!reader) return "";
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(parts).toString("utf8");
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
}

async function wrongKey(request: Request): Promise<Response> {
  const ip = clientIp(request.headers);
  const network = visitorHash(env().VISITOR_HASH_SECRET, { scope: "mcp", day: utcDay(new Date()), ip, agent: "" });
  // Assistants of many people can share one network, so this never holds up a good key.
  if (!(await allowed("wrongKey", network))) return refuse(429, "Too many requests with a wrong key. Wait a minute.", wait);
  return refuse(401, `This API key is wrong or was revoked. Make a new one at ${page()}`, {
    "WWW-Authenticate": 'Bearer realm="TapTrail", error="invalid_token"',
  });
}

type Handle = (request: Request, caller: Caller) => Promise<Response>;

/** Lets a request through to the MCP server only with a good key. */
export async function withKey(request: Request, handle: Handle): Promise<Response> {
  const started = performance.now();
  try {
    if (fromElsewhere(request)) return refuse(403, "Requests from other websites are not allowed.");

    const header = request.headers.get("authorization");
    if (!header) {
      return refuse(401, `Send your API key as "Authorization: Bearer <key>". Make one at ${page()}`, {
        "WWW-Authenticate": 'Bearer realm="TapTrail"',
      });
    }
    const key = readKey(header);
    const caller = key && (await findCaller(key));
    if (!caller) return await wrongKey(request);
    if (caller.blocked) return refuse(403, "TapTrail blocked this account.");
    if (!(await allowed("mcp", caller.keyId))) return refuse(429, "Too many requests with this key. Wait a minute.", wait);

    const body = await readBody(request);
    if (body === null) return refuse(413, "This request is too long. Send fewer links at once.");
    // Many calls in one request would count as one. MCP dropped such batches in 2025.
    if (body.trimStart().startsWith("[")) return refuse(400, "Send one message per request.");

    // The key ends here: nothing behind this line needs it, so nothing can log it.
    const headers = new Headers(request.headers);
    headers.delete("authorization");
    headers.delete("cookie");
    const answer = await handle(new Request(request.url, { method: "POST", headers, body, signal: request.signal }), caller);
    answer.headers.set("Cache-Control", HEADERS["Cache-Control"]);
    countUse(caller, request.headers.get("user-agent"), body, answer, started);
    return answer;
  } catch (error) {
    await reportError("MCP", error);
    return refuse(500, "Something went wrong at TapTrail. Try again in a moment.");
  }
}
