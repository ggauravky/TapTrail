import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { siteUrl } from "@/lib/app-url";
import { PENDING_MINUTES } from "@/lib/landing/pending-time";
import { checkAddress } from "@/lib/links/address";
import { checkAlias } from "@/lib/links/name-rules";

/**
 * A link that was pasted on the landing page and waits for its owner to sign in. It lives in a
 * cookie, because the address can be private: it must not get into a URL, a log or Sentry.
 * Nothing in it is trusted. makeLink() checks all of it again.
 */
export type Pending = {
  /** The request key of the link, so that one paste never becomes two links. */
  key: string;
  address: string;
  /** Empty for a random code. */
  alias: string;
  /** The visitor chose the name. Otherwise it came from the address, and another one will do. */
  own: boolean;
};

export const PENDING_COOKIE = "pending_link";
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Lines instead of JSON, which doubles each backslash: the longest address has to fit into 4 KB. */
export const packPending = ({ key, address, alias, own }: Pending, now = Date.now()): string =>
  Buffer.from([key, now.toString(36), own ? "1" : "0", alias, address].join("\n")).toString("base64url");

export function unpackPending(value: string | undefined, now = Date.now()): Pending | null {
  if (!value || value.length > 4000) return null;
  const parts = Buffer.from(value, "base64url").toString("utf8").split("\n");
  if (parts.length !== 5) return null;
  const [key, since, own, alias, address] = parts;
  const age = now - parseInt(since, 36);
  if (!UUID.test(key) || !(age >= 0 && age < PENDING_MINUTES * 60_000)) return null;
  const checked = checkAddress(address, []);
  if (!checked.ok || checked.value !== address || (alias && !checkAlias(alias).ok)) return null;
  return { key, address, alias, own: own === "1" };
}

export async function readPending(): Promise<Pending | null> {
  const kept = (await cookies()).get(PENDING_COOKIE)?.value;
  // Its age is asked now, and never while Next.js prepares a page.
  await io();
  return unpackPending(kept);
}

export async function keepPending(pending: Pending): Promise<void> {
  (await cookies()).set(PENDING_COOKIE, packPending(pending), {
    path: "/",
    maxAge: PENDING_MINUTES * 60,
    httpOnly: true,
    sameSite: "lax",
    secure: siteUrl().protocol === "https:",
  });
}

export async function forgetPending(): Promise<void> {
  (await cookies()).delete(PENDING_COOKIE);
}
