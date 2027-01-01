import "server-only";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { clientNetwork } from "@/lib/security/network";
import { allowed } from "@/lib/security/rate-limit";
import { visitorHash } from "@/lib/security/visitor";

/** Also for a link pasted on the landing page, on the way to signing in. The key lives only in Redis, for ten minutes. Without Redis people can still sign in: Google has limits of its own, and a passkey cannot be guessed. */
export async function tooManySignIns(from: Headers, rule: "signIn" | "passkey" | "paste"): Promise<boolean> {
  try {
    const network = visitorHash(env().VISITOR_HASH_SECRET, { scope: "sign-in", day: "", ip: clientNetwork(from), agent: "" });
    return !(await allowed(rule, network));
  } catch (error) {
    await reportError("Sign-in limit", error);
    return false;
  }
}
