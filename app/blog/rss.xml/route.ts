import { feed } from "@/lib/blog/feed";
import { hasBlog, visiblePosts } from "@/lib/blog/posts";

/** Made during the build. */
export function GET() {
  if (!hasBlog()) return new Response("Not found", { status: 404 });
  return new Response(feed(visiblePosts()), { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
