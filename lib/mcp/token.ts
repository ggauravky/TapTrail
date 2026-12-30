import "server-only";
import { isAPIError } from "better-auth/api";
import { verifyBearerToken } from "better-auth/oauth2";
import { z } from "zod";
import { issuer, resourceUrl } from "@/lib/mcp/oauth";
import { isScope, type Scope } from "@/lib/mcp/scopes";

/** Tokens of apps that signed in. Better Auth checks them with keys it remembers. They are never logged or kept. */

export type Token = { userId: string; clientId: string; scopes: readonly Scope[] };

/** Under this name Better Auth remembers the keys for five minutes, and asks at most twice a minute for one it does not know. */
const jwksCacheKey = {};

async function jwksFetch() {
  const { identity } = await import("@/lib/identity");
  return identity().api.getJwks();
}

const claims = z.object({
  sub: z.string().startsWith("user_"),
  azp: z.string().min(1).max(2048),
  scope: z.string().default(""),
});

/** "expired" was a good token once, so its app only has to renew it. Throws when the keys cannot be read. */
export async function checkToken(token: string): Promise<Token | "expired" | "wrong"> {
  let payload: unknown;
  try {
    // Signature, kind of token, who made it, times, and that it was made for this address and no other.
    payload = await verifyBearerToken(token, {
      verifyOptions: { issuer: issuer(), audience: resourceUrl(), typ: "at+jwt", requiredClaims: ["aud", "azp", "exp", "sub"] },
      jwksFetch,
      jwksCacheKey,
    });
  } catch (error) {
    if (!isAPIError(error) || error.status !== "UNAUTHORIZED") throw error;
    return error.message === "token expired" ? "expired" : "wrong";
  }
  const found = claims.safeParse(payload);
  if (!found.success) return "wrong";
  const { sub, azp, scope } = found.data;
  return { userId: sub, clientId: azp, scopes: scope.split(" ").filter(isScope) };
}
