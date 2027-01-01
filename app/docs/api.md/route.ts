import { siteUrl } from "@/lib/app-url";
import { apiGuide } from "@/lib/docs/api-prompt";

/** The guide to the API as plain Markdown, for agents. People find the page at /docs/api. */
export const GET = () =>
  new Response(apiGuide(siteUrl().href), {
    headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "public, max-age=3600", "X-Robots-Tag": "noindex" },
  });
