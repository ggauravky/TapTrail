import { openapi } from "@/lib/api/openapi";
import { siteUrl } from "@/lib/app-url";

/** Public: it describes the API and holds nothing of anyone. */
export const GET = () => Response.json(openapi(siteUrl().href), { headers: { "Cache-Control": "public, max-age=3600", "X-Robots-Tag": "noindex" } });
