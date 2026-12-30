import type { MDXComponents } from "mdx/types";
import Link from "next/link";
import { inlineLink } from "@/components/text-page";
import { sectionId } from "@/lib/docs/section-id";

/** How Markdown in content/blog becomes elements. Spacing is in the `post` class in app/globals.css. */
const components: MDXComponents = {
  h2: ({ children }) => <h2 id={sectionId(String(children))}>{children}</h2>,
  a: ({ href = "", children }) => (
    <Link href={href} prefetch={false} className={inlineLink}>
      {children}
    </Link>
  ),
};

export const useMDXComponents = (): MDXComponents => components;
