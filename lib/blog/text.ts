import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sectionId } from "@/lib/docs/section-id";

const WORDS_A_MINUTE = 220;

/** Facts taken from the text of a post, so they can never differ from it. Runs while the site is built. */
export function aboutText(slug: string) {
  const text = readFileSync(join(process.cwd(), "content/blog", `${slug}.mdx`), "utf8");
  const headings = [...text.matchAll(/^## (.+?)\s*$/gm)].map(([, title]) => ({ id: sectionId(title), title }));
  const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}’'-]*/gu)?.length ?? 0;
  return { headings, minutes: Math.max(1, Math.round(words / WORDS_A_MINUTE)) };
}
