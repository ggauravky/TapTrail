import type { AuthenticationResponseJSON, PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON, RegistrationResponseJSON } from "@simplewebauthn/browser";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";

type Cbor = number | string | Buffer | Map<number | string, Cbor>;

/** Just enough CBOR for a passkey. */
function cbor(value: Cbor): Buffer {
  const head = (major: number, size: number) =>
    size < 24 ? Buffer.from([(major << 5) | size]) : size < 256 ? Buffer.from([(major << 5) | 24, size]) : Buffer.from([(major << 5) | 25, size >> 8, size & 255]);
  if (typeof value === "number") return value >= 0 ? head(0, value) : head(1, -1 - value);
  if (typeof value === "string") return Buffer.concat([head(3, Buffer.byteLength(value)), Buffer.from(value)]);
  if (Buffer.isBuffer(value)) return Buffer.concat([head(2, value.length), value]);
  return Buffer.concat([head(5, value.size), ...[...value].flatMap(([key, one]) => [cbor(key), cbor(one)])]);
}

const sha256 = (data: Buffer | string) => createHash("sha256").update(data).digest();
const PRESENT = 1, VERIFIED = 4, WITH_KEY = 64;

type Lies = { origin?: string; host?: string; verified?: boolean };

/** A device with one passkey. It signs like a real one, so the server's own checks are tested. `lies` changes what it claims. */
export function device(site: string) {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const id = randomBytes(16);
  let counter = 0;
  const client = (type: string, challenge: string, origin = site) => Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  const data = (flags: number, { host = new URL(site).hostname, verified = true }: Lies) => {
    const count = Buffer.alloc(4);
    count.writeUInt32BE(++counter);
    return Buffer.concat([sha256(host), Buffer.from([flags | PRESENT | (verified ? VERIFIED : 0)]), count]);
  };
  const base = { id: id.toString("base64url"), rawId: id.toString("base64url"), type: "public-key" as const, clientExtensionResults: {} };

  return {
    id: base.id,
    create(options: PublicKeyCredentialCreationOptionsJSON, lies: Lies = {}): RegistrationResponseJSON {
      const jwk = publicKey.export({ format: "jwk" });
      const point = (part?: string) => Buffer.from(part ?? "", "base64url");
      const key = new Map<number, Cbor>([[1, 2], [3, -7], [-1, 1], [-2, point(jwk.x)], [-3, point(jwk.y)]]);
      const authData = Buffer.concat([data(WITH_KEY, lies), Buffer.alloc(16), Buffer.from([0, id.length]), id, cbor(key)]);
      const attestation = cbor(new Map<string, Cbor>([["fmt", "none"], ["attStmt", new Map()], ["authData", authData]]));
      return {
        ...base,
        response: { clientDataJSON: client("webauthn.create", options.challenge, lies.origin).toString("base64url"), attestationObject: attestation.toString("base64url"), transports: ["internal"] },
      };
    },
    use(options: PublicKeyCredentialRequestOptionsJSON, lies: Lies = {}): AuthenticationResponseJSON {
      const clientData = client("webauthn.get", options.challenge, lies.origin);
      const authData = data(0, lies);
      const signature = sign("sha256", Buffer.concat([authData, sha256(clientData)]), privateKey);
      return {
        ...base,
        response: { clientDataJSON: clientData.toString("base64url"), authenticatorData: authData.toString("base64url"), signature: signature.toString("base64url") },
      };
    },
  };
}
