import Link from "next/link";
import { cn } from "cn";
import { COVER_SIZE, drawCover, themed } from "@/lib/blog/covers";
import { postPath, type Post } from "@/lib/blog/posts";
import { aboutText } from "@/lib/blog/text";
import { readableDate } from "@/lib/pages";

/** Decoration beside a title, so screen readers skip it. */
export const Cover = ({ cover, className }: { cover: Post["cover"]; className?: string }) => (
  <svg
    viewBox={`0 0 ${COVER_SIZE.width} ${COVER_SIZE.height}`}
    aria-hidden="true"
    className={cn("block h-auto w-full", className)}
    // Our own drawing from lib/blog/covers.ts, which the share image uses too.
    dangerouslySetInnerHTML={{ __html: drawCover(cover, themed) }}
  />
);

/** When it was published and how long it takes to read. */
export const PostFacts = ({ post, className }: { post: Post; className?: string }) => (
  <div className={cn("flex flex-wrap items-center gap-x-5 gap-y-1 text-base text-muted-foreground", className)}>
    {post.published ? (
      <time dateTime={post.published}>{readableDate(post.published)}</time>
    ) : (
      <span className="rounded-full bg-muted px-2.5 py-0.5 font-medium text-foreground">Draft</span>
    )}
    <span>{aboutText(post.slug).minutes} min read</span>
  </div>
);

/** The whole card can be clicked, but only the title is the link, so it is read out once. */
export const PostCard = ({ post, wide = false, heading: Heading = "h2" }: { post: Post; wide?: boolean; heading?: "h2" | "h3" }) => (
  <article
    className={cn(
      "group relative overflow-hidden rounded-2xl border bg-card shadow-card transition-shadow duration-200 hover:shadow-lift",
      wide && "md:col-span-2 md:grid md:grid-cols-[1.25fr_1fr] md:items-center",
    )}
  >
    <Cover cover={post.cover} className={cn("border-b", wide && "md:border-r md:border-b-0")} />
    <div className={cn("p-5 sm:p-7", wide && "md:p-9")}>
      <PostFacts post={post} />
      <Heading className={cn("mt-3 text-2xl leading-snug font-semibold tracking-tight text-balance", wide && "md:text-3xl md:leading-tight")}>
        <Link
          href={postPath(post)}
          prefetch={false}
          className="underline-offset-4 outline-none group-hover:underline after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring/60 focus-visible:after:ring-inset"
        >
          {post.title}
        </Link>
      </Heading>
      <p className="mt-2 text-pretty text-muted-foreground">{post.description}</p>
    </div>
  </article>
);
