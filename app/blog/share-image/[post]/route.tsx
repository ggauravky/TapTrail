import { drawCover, light } from "@/lib/blog/covers";
import { postImage, visiblePosts, type Post } from "@/lib/blog/posts";
import { shareCard } from "@/lib/share-card";

const nameOf = (post: Post) => postImage(post).split("/").at(-1)!;

/** All of them are drawn during the build. Next.js wants at least one, also while every post is a draft. */
export function generateStaticParams() {
  const posts = visiblePosts();
  return posts.length > 0 ? posts.map((post) => ({ post: nameOf(post) })) : [{ post: "none" }];
}

export async function GET(_: Request, { params }: RouteContext<"/blog/share-image/[post]">) {
  const { post: name } = await params;
  const post = visiblePosts().find((one) => nameOf(one) === name);
  if (!post) return new Response("Not found", { status: 404 });
  return shareCard({ kind: "Blog", title: post.title, art: drawCover(post.cover, light) });
}
