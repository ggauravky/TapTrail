import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { commandFor, GUIDE_APPS, PLACEHOLDER, TESTED_APPS } from "@/lib/keys/connect";
import { everything } from "@/components/landing/index-list";
import { isTool } from "@/lib/mcp/tool-names";
import { pages as guides } from "@/lib/pages";

const read = (file: string) => readFileSync(file, "utf8");
const landing = ["app/page.tsx", "components/landing-connect.tsx", ...readdirSync("components/landing").map((file) => `components/landing/${file}`), "lib/landing/sample.ts", "lib/landing/actions.ts", "components/pending-link.tsx"].map(read).join("\n");
const pages = { landing, guide: read("app/docs/mcp/page.tsx") };
const server = read("lib/mcp/tools.ts");

describe("what public pages say about assistants", () => {
  it("shows a placeholder and never something that looks like a key", () => {
    expect(commandFor("https://taptrail.test/api/mcp")).toContain(`Bearer ${PLACEHOLDER}`);
    for (const text of Object.values(pages)) expect(text).not.toMatch(/tt_[0-9A-Za-z]{8}/);
  });

  it("names only apps with a guide, and calls none tested before it was", () => {
    expect(GUIDE_APPS).toEqual(["Claude Code", "Codex", "Antigravity", "Gemini app"]);
    // Change this together with the note in docs/assistant-sign-in.md that says when and how it was tested.
    expect(TESTED_APPS).toEqual([]);
    expect(pages.landing).not.toContain("Tested with");
    expect(pages.landing).not.toMatch(/ChatGPT|OpenAI|\bCursor\b|Gemini CLI|Copilot|Grok/);
    // In general text the landing page says "your AI assistant".
    expect(pages.landing.replaceAll(/Claude Code|claude-code|claudeCode/g, "")).not.toMatch(/claude/i);
    // In the guide, apps come only from the list, which knows which ones were tested.
    expect(pages.guide).not.toMatch(/claude|codex|gemini|antigravity|cursor/i);
  });

  it("lists every tool in the guide, and no other", () => {
    const registered = [...server.matchAll(/registerTool\(\s*"(\w+)"/g)].map(([, name]) => name);
    const listed = [...pages.guide.matchAll(/<Tool key="t" name="(\w+)"/g)].map(([, name]) => name);
    expect(registered.every(isTool)).toBe(true);
    expect(listed.toSorted()).toEqual(registered.toSorted());
  });

  it("states the limits of the code", () => {
    const limits = read("lib/security/rate-limit.ts");
    expect(limits).toContain('mcp: [60, "1 m"]');
    expect(limits).toContain('mcpDay: [100, "1 d"]');
    expect(limits).toMatch(/createDay: \[200, "1 d"\]/);
    expect(server).toContain("z.array(wish).min(1).max(10)");
    expect(server).toContain("z.int().min(1).max(25).default(10)");
  });

  it("takes its numbers from the sample data, which landing-sample.test.ts adds up", () => {
    for (const file of ["hero", "five-jobs", "ask", "statistics", "bigger-jobs"]) {
      const text = read(`components/landing/${file}.tsx`);
      expect(text, file).toContain('from "@/lib/landing/sample"');
      expect(text, file).not.toMatch(/\b\d+ clicks\b/);
    }
  });

  it("has every section that a menu or a link points to", () => {
    const ids = [...pages.landing.matchAll(/(?:<Part|<section|<div)\s+id="([\w-]+)"/g)].map(([, id]) => id);
    expect(ids).toEqual([...new Set(ids)]);
    const links = [...(pages.landing + read("components/landing-header.tsx")).matchAll(/href[:=]\s?\{?"\/?#([\w-]+)"/g)].map(([, id]) => id);
    expect(links.length).toBeGreaterThan(4);
    for (const id of links) expect([...ids, "top"]).toContain(id);
  });

  it("sends no part hidden, so that an address with a # finds its section", () => {
    expect(read("app/page.tsx")).not.toContain("<Suspense");
  });

  it("makes no promise that is not true", () => {
    expect(pages.landing).not.toMatch(/open[- ]source|unlimited|forever free|GDPR|trusted by/i);
  });

  it("leads from the list of features to every guide", () => {
    const listed = new Set(everything.flatMap(([, entries]) => entries.map(([, , to]) => (typeof to === "string" ? to : to.path))));
    // The MCP guide leads to the guide of each app.
    const missing = Object.values(guides).map(({ path }) => path).filter((path) => path.startsWith("/docs/") && !path.startsWith("/docs/mcp/") && ![guides.bitly.path, guides.prompts.path].includes(path as never) && !listed.has(path));
    expect(missing).toEqual([]);
  });
});
