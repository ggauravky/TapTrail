import "server-only";
import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import { db } from "@/lib/db";
import { identity } from "@/lib/identity";
import { appName } from "@/lib/keys/connection";
import { isScope, type Scope } from "@/lib/mcp/scopes";

/** What an app asks for, as Better Auth signed it. */
export type AppRequest = {
  clientId: string;
  name: string;
  /** The app proved that this address is its own. Null for apps that only said a name. */
  host: string | null;
  /** Where the person goes afterwards. Null means a program on their own computer. */
  back: string | null;
  scopes: Scope[];
};

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Never a page that runs code here. */
export const isSafeReturn = (address: string) => URL.canParse(address) && !/^(?:javascript|data|vbscript|blob|file):/i.test(new URL(address).protocol);

/** Null when somebody changed the request, when it is older than ten minutes, or when the app is unknown. */
export async function readAppRequest(query: string): Promise<AppRequest | null> {
  const { secret } = await identity().$context;
  if (!(await verifyOAuthQueryParams(query, secret))) return null;
  const params = new URLSearchParams(query);
  const clientId = params.get("client_id") ?? "";
  const redirect = params.get("redirect_uri") ?? "";
  if (!isSafeReturn(redirect)) return null;
  const app = await db().oauthClient.findUnique({ where: { clientId }, select: { name: true, disabled: true } });
  if (!app || app.disabled) return null;
  const to = new URL(redirect);
  const web = /^https?:$/.test(to.protocol);
  return {
    clientId,
    name: appName(clientId, app.name),
    host: URL.canParse(clientId) ? new URL(clientId).hostname : null,
    back: web ? (LOOPBACK.has(to.hostname) ? null : to.hostname) : `${to.protocol}//`,
    scopes: (params.get("scope")?.split(" ") ?? []).filter(isScope),
  };
}
