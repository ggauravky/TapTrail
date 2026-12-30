import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { commandFor, GUIDE_APPS, PLACEHOLDER, TESTED_APPS } from "@/lib/keys/connect";
import { isTool } from "@/lib/mcp/tool-names";

const read = (file: string) => readFileSync(file, "utf8");
const landing = ["app/page.tsx", "components/landing-connect.tsx", "components/landing-features.tsx", "components/landing-product.tsx"].map(read).join("\n");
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
    expect(pages.landing.replaceAll(/Claude Code|claude-code/g, "")).not.toMatch(/claude/i);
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

  it("shows links in the product view that fit its chart", () => {
    const days = /const DAYS = \[([\d, ]+)\]/.exec(pages.landing)?.[1].split(",").map(Number) ?? [];
    const links = [...pages.landing.matchAll(/to: "[^"]+", clicks: (\d+)/g)].map(([, clicks]) => Number(clicks));
    const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
    expect(days).toHaveLength(30);
    expect(sum(links)).toBe(sum(days));
  });

  it("shows clicks in the example that add up", () => {
    const week = /const WEEK = \[([\d, ]+)\]/.exec(pages.landing)?.[1].split(",").map(Number) ?? [];
    expect(week).toHaveLength(7);
    expect(week.reduce((sum, clicks) => sum + clicks, 0)).toBe(42);
  });
});
