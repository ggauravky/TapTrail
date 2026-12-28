import type { MetadataRoute } from "next";
import { absolute, pages } from "@/lib/pages";

export default function sitemap(): MetadataRoute.Sitemap {
  return Object.values(pages).map(({ path, changed }) => ({ url: absolute(path), lastModified: changed }));
}
