import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";

/**
 * The few calls TapTrail needs, straight to Cloudinary's REST API. Pictures are
 * stored as "authenticated": without a signature their address answers 401. That
 * signature never expires, so it is never sent to a browser either.
 */

const TIMEOUT_MS = 25_000;

/** Its message goes to the user. */
export class ImageError extends Error {}
export const IMAGES_DOWN = "The image service does not answer right now. Try again in a few minutes.";

function settings() {
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;
  if (!cloud || !key || !secret) throw new Error("Cloudinary is not set up");
  return { cloud, key, secret };
}

const sha256 = (text: string) => createHash("sha256").update(text);

/** Signs every field that is sent, except the file and the key. */
function signedForm(fields: Record<string, string>): FormData {
  const { key, secret } = settings();
  const all: Record<string, string> = { ...fields, timestamp: String(Math.floor(Date.now() / 1000)) };
  const line = Object.keys(all).sort().map((name) => `${name}=${all[name]}`).join("&");
  const form = new FormData();
  for (const [name, value] of Object.entries(all)) form.set(name, value);
  form.set("api_key", key);
  form.set("signature", sha256(line + secret).digest("hex"));
  return form;
}

const post = (action: "upload" | "destroy", form: FormData) =>
  fetch(`https://api.cloudinary.com/v1_1/${settings().cloud}/image/${action}`, {
    method: "POST",
    body: form,
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

const uploaded = z.object({
  public_id: z.string(),
  type: z.literal("authenticated"),
  format: z.literal("webp"),
  width: z.int().positive(),
  height: z.int().positive(),
  bytes: z.int().positive(),
});

/** Test pictures stay apart from real ones. */
export const publicIdFor = (id: string) =>
  `${process.env.VERCEL_ENV === "production" ? "taptrail" : "taptrail-dev"}/${id}`;

/**
 * Only the new WebP is stored, never the file that was sent. Cloudinary leaves
 * place, camera and other details out of a picture it makes itself.
 */
export async function uploadImage(bytes: Uint8Array<ArrayBuffer>, publicId: string, fit = "c_limit,h_2000,w_2000") {
  const form = signedForm({
    public_id: publicId,
    type: "authenticated",
    allowed_formats: "jpg,png,webp",
    overwrite: "false",
    transformation: `${fit}/f_webp/q_auto:good`,
  });
  form.set("file", new Blob([bytes]));
  const reply = await post("upload", form);
  if (reply.status === 400) throw new ImageError("This picture could not be opened. Try another file.");
  if (!reply.ok) throw new Error(`Cloudinary upload: ${reply.status}`);
  const { width, height, bytes: size } = uploaded.parse(await reply.json());
  return { publicId, width, height, bytes: size };
}

/** `width` asks for a smaller copy. Cloudinary makes it once, and never a larger one than the file. */
export function deliveryUrl(publicId: string, width?: number): string {
  const { cloud, secret } = settings();
  const path = `${width ? `c_limit,w_${width}/f_webp/q_auto:good/` : ""}${publicId}.webp`;
  const signature = sha256(path + secret).digest("base64url").slice(0, 8);
  return `https://res.cloudinary.com/${cloud}/image/authenticated/s--${signature}--/${path}`;
}

/** The picture, for a route that has checked who may see it. */
export async function fetchImage(publicId: string, width?: number): Promise<ReadableStream<Uint8Array>> {
  const reply = await fetch(deliveryUrl(publicId, width), { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!reply.ok || !reply.body) throw new Error(`Cloudinary delivery: ${reply.status}`);
  return reply.body;
}

/** Erases the file for good, also from Cloudinary's delivery servers. Fine when it is gone already. */
export async function destroyImage(publicId: string): Promise<void> {
  const reply = await post("destroy", signedForm({ public_id: publicId, type: "authenticated", invalidate: "true" }));
  const { result } = (await reply.json()) as { result?: unknown };
  if (!reply.ok || (result !== "ok" && result !== "not found")) throw new Error(`Cloudinary destroy: ${reply.status}`);
}

/** The free plan counts storage, traffic and changes together, as credits per 30 days. */
export async function imageCredits(): Promise<{ used: number; limit: number | null }> {
  const { cloud, key, secret } = settings();
  const reply = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/usage`, {
    headers: { authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}` },
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!reply.ok) throw new Error(`Cloudinary usage: ${reply.status}`);
  const { credits } = z
    .object({ credits: z.object({ usage: z.number(), limit: z.number().optional() }) })
    .parse(await reply.json());
  return { used: credits.usage, limit: credits.limit ?? null };
}
