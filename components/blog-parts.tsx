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

/** One post in a list. The whole row can be clicked, but only the title is the link, so it is read out once. */
export const PostRow = ({ post, heading: Heading = "h2" }: { post: Post; heading?: "h2" | "h3" }) => (
  <article className="group relative grid gap-x-10 gap-y-5 py-8 sm:grid-cols-[minmax(0,1fr)_14rem] sm:items-center sm:py-10">
    <div>
      <PostFacts post={post} />
      <Heading className="mt-2 text-2xl leading-snug font-semibold tracking-tight text-balance">
        <Link
          href={postPath(post)}
          prefetch={false}
          className="underline-offset-4 outline-none group-hover:underline after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/60"
        >
          {post.title}
        </Link>
      </Heading>
      <p className="mt-2 max-w-[60ch] text-pretty text-muted-foreground">{post.description}</p>
    </div>
    <Cover cover={post.cover} className="hidden rounded-xl border sm:block" />
  </article>
);
