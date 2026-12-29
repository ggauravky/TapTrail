import { createSign, generateKeyPairSync, type KeyObject } from "node:crypto";

/** A sign-in server of our own, so tests can make good and bad tokens. */
export const HOST = "test-host-1.clerk.accounts.dev";
export const ISSUER = `https://${HOST}`;
export const PUBLISHABLE_KEY = `pk_test_${btoa(`${HOST}$`)}`;

const pair = () => generateKeyPairSync("rsa", { modulusLength: 2048 });
const ours = pair();
/** Has the same name as our key, but nobody trusts it. */
export const stranger = pair().privateKey;

export const jwks = { keys: [{ ...ours.publicKey.export({ format: "jwk" }), kid: "ins_1", alg: "RS256", use: "sig" }] };

const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const now = () => Math.floor(Date.now() / 1000);

type Change = { header?: Record<string, unknown>; claims?: Record<string, unknown>; key?: KeyObject };

/** A good token for `resource`, apart from the changes. A claim set to undefined is left out. */
export function makeToken(resource: string, { header, claims, key = ours.privateKey }: Change = {}): string {
  const body = `${part({ alg: "RS256", typ: "at+jwt", kid: "ins_1", ...header })}.${part({
    iss: ISSUER,
    sub: "user_1",
    client_id: "client_1",
    aud: resource,
    scope: "links:read links:write offline_access",
    jti: "oat_1",
    iat: now() - 10,
    nbf: now() - 10,
    exp: now() + 3600,
    ...claims,
  })}`;
  return `${body}.${createSign("RSA-SHA256").update(body).sign(key).toString("base64url")}`;
}
