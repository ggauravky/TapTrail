import { ChevronDown } from "lucide-react";
import type { MDXContent } from "mdx/types";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Cover, PostCard, PostFacts } from "@/components/blog-parts";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { CopyButton } from "@/components/copy-button";
import { DocsToc } from "@/components/docs-toc";
import { JsonLd } from "@/components/json-ld";
import { inlineLink } from "@/components/text-page";
import { articleData, author, findPost, postMetadata, postPath, visiblePosts } from "@/lib/blog/posts";
import { aboutText } from "@/lib/blog/text";
import { absolute, pages, readableDate } from "@/lib/pages";

/** Next.js wants at least one address. While every post is a draft, that is one without a post. */
export function generateStaticParams() {
  const posts = visiblePosts();
  return posts.length > 0 ? posts.map(({ slug }) => ({ slug })) : [{ slug: "none" }];
}

export async function generateMetadata({ params }: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const post = findPost((await params).slug);
  return post ? postMetadata(post) : {};
}

export default async function PostPage({ params }: PageProps<"/blog/[slug]">) {
  const post = findPost((await params).slug);
  if (!post) notFound();
  const { default: Text } = (await import(`@/content/blog/${post.slug}.mdx`)) as { default: MDXContent };
  const { headings } = aboutText(post.slug);
  const others = visiblePosts()
    .filter(({ slug }) => slug !== post.slug)
    .slice(0, 2);
  return (
    <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pt-3 pb-20 sm:px-6 sm:pt-6 sm:pb-28">
      <Breadcrumbs page={{ path: postPath(post), label: post.title }} within={[pages.blog]} />
      <header className="mx-auto mt-8 max-w-3xl text-center sm:mt-12">
        <h1 className="text-title font-semibold text-balance sm:text-5xl sm:leading-[1.08]">{post.title}</h1>
        <p className="mx-auto mt-4 max-w-[56ch] text-lg text-pretty text-muted-foreground sm:text-xl">{post.description}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
          <a href={author.url} rel="author" className={`${inlineLink} inline-flex min-h-11 items-center`}>
            {author.name}
          </a>
          <PostFacts post={post} />
        </div>
      </header>
      <Cover cover={post.cover} className="mt-8 max-h-[26rem] rounded-2xl border sm:mt-12" />
      <div className="mt-10 grid gap-x-14 sm:mt-14 lg:grid-cols-[minmax(0,1fr)_14rem]">
        <aside className="hidden lg:order-last lg:block">
          <nav aria-label="On this page" className="sticky top-24">
            <h2 className="mb-3 font-medium">On this page</h2>
            <DocsToc items={headings} />
          </nav>
        </aside>
        <div className="min-w-0 lg:justify-self-end lg:pr-4">
          <details className="group mb-8 rounded-xl border lg:hidden">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between rounded-xl px-4 font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/60 [&::-webkit-details-marker]:hidden">
              On this page
              <ChevronDown aria-hidden="true" className="size-5 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
            </summary>
            <ul className="border-t px-4 py-2">
              {headings.map(({ id, title }) => (
                <li key={id}>
                  <a href={`#${id}`} className="flex min-h-11 items-center text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60">
                    {title}
                  </a>
                </li>
              ))}
            </ul>
          </details>
          <div className="post max-w-[68ch] text-lg leading-relaxed text-pretty">
            <Text />
          </div>
          {post.changed ? (
            <p className="mt-10 text-base text-muted-foreground">
              Last updated on <time dateTime={post.changed}>{readableDate(post.changed)}</time>
            </p>
          ) : null}
          <div className="mt-12 flex max-w-[68ch] flex-wrap items-center justify-between gap-4 border-t pt-6">
            <p className="text-muted-foreground">Know someone who would like this?</p>
            <CopyButton text={absolute(postPath(post))} label="Copy link to post" className="border bg-card hover:bg-muted" />
          </div>
        </div>
      </div>
      {others.length > 0 ? (
        <section aria-labelledby="more" className="mt-16 border-t pt-12 sm:mt-24 sm:pt-16">
          <h2 id="more" className="text-title font-semibold">
            More posts
          </h2>
          <div className="mt-8 grid gap-5 md:grid-cols-2 md:gap-6">
            {others.map((other) => (
              <PostCard key={other.slug} post={other} heading="h3" />
            ))}
          </div>
        </section>
      ) : null}
      <JsonLd data={articleData(post)} />
    </main>
  );
}
