import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";

export type TurnstileAction = "create-link" | "report-link";

const response = z.object({
  success: z.boolean(),
  hostname: z.string().optional(),
  action: z.string().optional(),
});

/** Any failure, including Cloudflare being unreachable, means "not verified". */
export async function verifyTurnstile(token: string, action: TurnstileAction): Promise<boolean> {
  if (!token || token.length > 2048) return false;
  try {
    const reply = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret: env().TURNSTILE_SECRET_KEY, response: token }),
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    const result = response.parse(await reply.json());
    if (!result.success) return false;
    // Local and preview use Cloudflare's test keys, which return placeholders here.
    if (process.env.NODE_ENV !== "production" || process.env.VERCEL_ENV === "preview") return true;
    return (
      result.action === action &&
      result.hostname === new URL(env().NEXT_PUBLIC_APP_URL).hostname
    );
  } catch {
    return false;
  }
}
