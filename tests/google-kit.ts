import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { beforeAll, vi } from "vitest";

export type Profile = { sub: string; email: string; email_verified?: boolean; name?: string };

export const cookiesOf = (reply: Response) =>
  reply.headers.getSetCookie().filter((cookie) => !/max-age=0\b/i.test(cookie)).map((cookie) => cookie.split(";")[0]).join("; ");

/** Stands in for Google during a test file. `profile` is its answer for the next visit. */
export function fakeGoogle(site: string) {
  const google = { profile: { sub: "", email: "" } as Profile };
  const real = globalThis.fetch;
  beforeAll(async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", site);
    // BETTER_AUTH_SECRET stays the one from .env.local: the key that signs tokens is kept in
    // the test database, and the app on this computer has to be able to read it too.
    vi.stubEnv("GOOGLE_CLIENT_ID", "client.example");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "not-a-secret");
    const key = await generateKeyPair("RS256");
    const jwk = { ...(await exportJWK(key.publicKey)), kid: "k", alg: "RS256", use: "sig" };
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.startsWith("https://www.googleapis.com/oauth2/v3/certs")) return Response.json({ keys: [jwk] });
      if (!url.startsWith("https://oauth2.googleapis.com/token")) return real(input, init);
      const idToken = await new SignJWT({ email_verified: true, name: "Test Person", picture: "https://x.example/p.png", ...google.profile })
        .setProtectedHeader({ alg: "RS256", kid: "k" })
        .setIssuer("https://accounts.google.com")
        .setAudience("client.example")
        .setIssuedAt()
        .setExpirationTime("1h")
        .sign(key.privateKey);
      return Response.json({ access_token: "google-access", refresh_token: "google-refresh", id_token: idToken, token_type: "Bearer", expires_in: 3600, scope: "openid email profile" });
    });
  });
  return google;
}
