import { createHmac, timingSafeEqual } from "node:crypto";
import { isOwnHost } from "@/lib/links/own-hosts";

/**
 * Proof that a visitor came through the short link of a protected picture. The
 * short link checks the password and counts the visit, then sets this cookie.
 * It holds when it ends and a signature, nothing about the visitor. The browser
 * sends it back only to this one picture, and scripts cannot read it.
 */
const COOKIE = "image-pass";
export const PASS_SECONDS = 5 * 60;

export type Pass = {
  imageId: string;
  /** Part of the signature, so a new password ends every pass given out before. */
  passwordHash: string | null;
};

const signature = (secret: string, { imageId, passwordHash }: Pass, ends: number) =>
  createHmac("sha256", secret).update(JSON.stringify(["image-pass", imageId, passwordHash, ends])).digest("base64url");

/** The Set-Cookie line for someone who has just passed the check. */
export function passCookie(secret: string, pass: Pass, now: Date): string {
  const ends = Math.floor(now.getTime() / 1000) + PASS_SECONDS;
  const value = `${ends}.${signature(secret, pass, ends)}`;
  return `${COOKIE}=${value}; Path=/i/${pass.imageId}; Max-Age=${PASS_SECONDS}; HttpOnly; Secure; SameSite=Lax`;
}

/** Does the request carry a valid pass for this picture? */
export function hasPass(secret: string, pass: Pass, headers: Headers, now: Date): boolean {
  // Another cookie of that name may have been set from elsewhere, so every one is tried.
  return Array.from((headers.get("cookie") ?? "").matchAll(/(?:^|;\s*)image-pass=(\d{1,12})\.([\w-]{43})(?=;|$)/g)).some(
    ([, end, signed]) => {
      const ends = Number(end);
      return (
        ends * 1000 > now.getTime() &&
        timingSafeEqual(Buffer.from(signed), Buffer.from(signature(secret, pass, ends)))
      );
    },
  );
}

/** The picture a destination names, or null when it leads anywhere else. */
export function imageIdOf(destination: string, appUrl: string): string | null {
  const url = URL.parse(destination);
  const id = url?.pathname.match(/^\/i\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/)?.[1];
  return url && id && isOwnHost(url.hostname, appUrl) ? id : null;
}
