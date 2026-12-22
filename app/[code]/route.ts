import { after } from "next/server";
import { countryOf, deviceOf, referrerHostOf, trafficType } from "@/lib/clicks/classify";
import { recordClick } from "@/lib/clicks/record";
import { env } from "@/lib/env";
import { isCodeShape, isReserved } from "@/lib/links/code";
import { findLink } from "@/lib/links/find-link";
import { missingPage } from "@/lib/links/missing-page";
import { clientIp, utcDay, visitorHash } from "@/lib/security/visitor";

const NO_STORE = "private, no-store";

function page(status: 404 | 429, title: string, text: string): Response {
  return new Response(missingPage(title, text), {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": NO_STORE,
      ...(status === 429 && { "Retry-After": "60" }),
    },
  });
}

const missing = () =>
  page(404, "This trail ends here", "The address may be mistyped, or its owner turned the link off.");

async function follow(request: Request, { params }: RouteContext<"/[code]">) {
  const { code } = await params;
  if (!isCodeShape(code) || isReserved(code)) return missing();

  const { headers, method } = request;
  const at = new Date();
  const ip = clientIp(headers);
  const agent = headers.get("user-agent")?.slice(0, 512) ?? "";

  const link = await findLink(code, () =>
    visitorHash(env().VISITOR_HASH_SECRET, { scope: "miss", day: utcDay(at), ip, agent: "" }),
  );
  if ("limited" in link) {
    return page(429, "Too many tries", "Wait a minute, then open the link again.");
  }
  if ("missing" in link) return missing();

  const click = {
    linkId: link.id,
    at,
    traffic: trafficType(method, headers),
    device: deviceOf(headers),
    country: countryOf(headers),
    referrerHost: referrerHostOf(headers, env().NEXT_PUBLIC_APP_URL),
    ip,
    agent,
  };
  after(() =>
    recordClick(click).catch((error: unknown) =>
      console.error("Click not recorded:", error instanceof Error ? error.name : "unknown"),
    ),
  );

  return new Response(null, {
    status: 302,
    headers: { Location: link.url, "Cache-Control": NO_STORE },
  });
}

export const GET = follow;
export const HEAD = follow;
