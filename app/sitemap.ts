import type { MetadataRoute } from "next";
import { hasBlog, lastChange, postPath, visiblePosts } from "@/lib/blog/posts";
import { absolute, pages, type PublicPage } from "@/lib/pages";

export default function sitemap(): MetadataRoute.Sitemap {
  const posts = visiblePosts().flatMap((post) => {
    const day = lastChange(post);
    return day ? [{ path: postPath(post), changed: day }] : [];
  });
  const open = Object.values<PublicPage>(pages).filter(({ kind }) => kind !== "blog" || hasBlog());
  return [...open, ...posts].map(({ path, changed }) => ({ url: absolute(path), lastModified: changed }));
}
