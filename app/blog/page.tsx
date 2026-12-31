import { Rss } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PostRow } from "@/components/blog-parts";
import { JsonLd } from "@/components/json-ld";
import { buttonVariants } from "@/components/ui/button";
import { articleData, FEED, feedLink, visiblePosts } from "@/lib/blog/posts";
import { absolute, pageMetadata, pages } from "@/lib/pages";

const metadataOfPage = pageMetadata(pages.blog);
export const metadata: Metadata = {
  ...metadataOfPage,
  alternates: { ...metadataOfPage.alternates, types: feedLink },
};

export default function BlogPage() {
  const posts = visiblePosts();
  if (posts.length === 0) notFound();
  return (
    <main id="main" className="mx-auto w-full max-w-4xl flex-1 px-4 pt-12 pb-20 sm:px-6 sm:pt-20 sm:pb-28">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-5">
        <div>
          <h1 className="text-title font-semibold text-balance sm:text-5xl">{pages.blog.title}</h1>
          <p className="mt-3 max-w-[46ch] text-lg text-pretty text-muted-foreground">
            How TapTrail is built, what it gets right, and where its limits are.
          </p>
        </div>
        <a href={FEED} className={buttonVariants({ variant: "outline" })}>
          <Rss aria-hidden="true" />
          RSS feed
        </a>
      </div>
      <div className="mt-10 divide-y border-y sm:mt-14">
        {posts.map((post) => (
          <PostRow key={post.slug} post={post} />
        ))}
      </div>
      <JsonLd
        data={{
          "@type": "Blog",
          name: "TapTrail blog",
          description: pages.blog.description,
          url: absolute(pages.blog.path),
          blogPost: posts.map(articleData),
        }}
      />
    </main>
  );
}
