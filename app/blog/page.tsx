import { Rss } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PostCard } from "@/components/blog-parts";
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
    <main id="main" className="relative isolate mx-auto w-full max-w-6xl flex-1 px-4 pt-14 pb-20 sm:px-6 sm:pt-20 sm:pb-28">
      <div aria-hidden="true" className="grid-lines absolute inset-x-0 top-0 -z-10 h-80" />
      <div className="text-center">
        <h1 className="text-display font-semibold text-balance">{pages.blog.title}</h1>
        <p className="mx-auto mt-5 max-w-[46ch] text-lg text-balance text-muted-foreground sm:text-xl">
          How TapTrail is built, what it gets right, and where its limits are.
        </p>
      </div>
      <div className="mt-12 grid gap-5 sm:mt-16 md:grid-cols-2 md:gap-6">
        {posts.map((post, at) => (
          // An even number of cards below the first one leaves no gap.
          <PostCard key={post.slug} post={post} wide={at === 0 && posts.length % 2 === 1} />
        ))}
      </div>
      <p className="mt-12 text-center">
        <a href={FEED} className={buttonVariants({ variant: "outline" })}>
          <Rss aria-hidden="true" />
          RSS feed
        </a>
      </p>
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
