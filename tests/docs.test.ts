import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { GET } from "@/app/docs/search-index/route";
import { appInfo, apps, APPS_CHECKED } from "@/lib/docs/apps";
import { readPage } from "@/lib/docs/read-page";
import { mark, search, type Entry } from "@/lib/docs/search";
import { sectionId } from "@/lib/docs/section-id";
import { setupPrompt } from "@/lib/docs/setup-prompt";
import { promptGroups } from "@/lib/docs/prompts";
import { neighbours, topics } from "@/lib/docs/topics";
import {
  antigravityConfig,
  claudeSignInCommand,
  codexConfig,
  copilotConfig,
  cursorConfig,
  geminiCliCommand,
  grokCommand,
  PLACEHOLDER,
  TESTED_APPS,
} from "@/lib/keys/connect";
import { pages, pagesOf } from "@/lib/pages";

const read = (file: string) => readFileSync(file, "utf8");
const url = "https://tap.example/api/mcp";
const guides = [...pagesOf("guide"), ...pagesOf("app")];

// Buttons that run in the browser cannot be drawn here, which React reports.
vi.spyOn(console, "error").mockImplementation(() => undefined);
const index: Entry[] = await GET().json();
const entry = (path: string) => index.find((one) => one.path === path);

describe("the order of the docs", () => {
  it("has every guide in exactly one topic", () => {
    const listed = topics.flatMap((topic) => topic.pages.map(({ path }) => path));
    expect(listed.toSorted()).toEqual(guides.map(({ path }) => path).toSorted());
  });

  it("leads through all guides in both directions", () => {
    let page: (typeof guides)[number] | undefined = topics[0].pages[0];
    const seen: string[] = [];
    while (page && seen.length < 100) {
      seen.push(page.path);
      const { next } = neighbours(page);
      if (next) expect(neighbours(next).previous).toBe(page);
      page = next;
    }
    expect(seen).toHaveLength(guides.length);
    expect(neighbours(pages.docs)).toEqual({ previous: undefined, next: undefined });
  });
});

describe("the search index", () => {
  it("holds every guide with its headings and words", () => {
    expect(index.map(({ path }) => path).toSorted()).toEqual(guides.map(({ path }) => path).toSorted());
    for (const { path, sections } of index) {
      expect(sections.length, path).toBeGreaterThan(3);
      for (const { title, text } of sections) expect(text.length, `${path} ${title}`).toBeGreaterThan(20);
      const ids = sections.map(({ id }) => id);
      expect(new Set(ids).size, path).toBe(ids.length);
    }
  });

  it("reads tables, lists, commands and links as words", () => {
    const text = (path: string) => entry(path)?.sections.map((section) => section.text).join(" ") ?? "";
    expect(text("/docs/mcp")).toContain("turn_link_off");
    expect(text("/docs/mcp/codex")).toContain("codex mcp login taptrail");
    expect(text("/docs/mcp/codex")).toContain("%USERPROFILE%\\.codex\\config.toml");
    expect(text("/docs/prompts")).toContain("Is link ko chhota kar do");
    expect(text("/docs/bitly-alternative")).toContain("Bitly");
  });

  it("is small, because it is loaded on phones", () => expect(JSON.stringify(index).length).toBeLessThan(150_000));

  it("refuses a page that is no guide", () => expect(() => readPage(() => createElement("p"))).toThrow());
});

describe("search", () => {
  const first = (query: string) => search(index, query)[0]?.href;

  it("finds what people look for", () => {
    expect(first("codex")).toBe("/docs/mcp/codex");
    expect(first("chatgpt")).toBe("/docs/mcp/chatgpt");
    expect(first("hinglish")).toMatch(/^\/docs\/prompts/);
    expect(first("bitly")).toMatch(/^\/docs\/bitly-alternative/);
    expect(first("click limit")).toBe("/docs/password-and-expiring-links#click-limit");
    expect(first("disconnect cursor")).toBe("/docs/mcp/cursor#disconnect");
    expect(first("CONFIG.TOML")).toMatch(/^\/docs\/mcp\/codex/);
  });

  it("needs every word, and shows at most three places of a page", () => {
    expect(search(index, "codex xylophone")).toEqual([]);
    expect(search(index, "   ")).toEqual([]);
    const counts = Map.groupBy(search(index, "key", 100), (hit) => hit.page);
    for (const hits of counts.values()) expect(hits.length).toBeLessThanOrEqual(3);
  });

  it("leads only to headings that exist", () => {
    for (const hit of search(index, "link", 100)) {
      const [path, id = ""] = hit.href.split("#");
      expect(entry(path)?.sections.some((section) => section.id === id)).toBe(true);
    }
  });

  it("takes typed signs as text, and marks them", () => {
    expect(() => search(index, "((( [a-z] \\ $ *")).not.toThrow();
    expect(search(index, "doesn't")).toEqual(search(index, "doesn’t"));
    expect(mark("Copy the Link, link", "link")).toEqual([
      { text: "Copy the ", marked: false },
      { text: "Link", marked: true },
      { text: ", ", marked: false },
      { text: "link", marked: true },
    ]);
    expect(mark("nothing", "")).toEqual([{ text: "nothing", marked: false }]);
  });

  it("makes readable anchors", () => expect(sectionId("What the numbers can’t tell you")).toBe("what-the-numbers-cant-tell-you"));
});

describe("the guides for apps", () => {
  it("calls an app tested only if it was", () => {
    expect(apps.filter((app) => app.tested).map((app) => app.name).toSorted()).toEqual([...TESTED_APPS].toSorted());
  });

  it("has a page, a tab and an official source for each app", () => {
    const picker = read("components/app-picker.tsx");
    for (const { id, source } of apps) {
      expect(pagesOf("app").map(({ path }) => path)).toContain(`/docs/mcp/${id}`);
      const page = read(`app/docs/mcp/${id}/page.tsx`);
      expect(page).toContain(`appInfo("${id}")`);
      expect(picker).toContain(`#pick-${id}:checked`);
      expect(new URL(source).protocol).toBe("https:");
    }
    expect(pagesOf("app")).toHaveLength(apps.length + 1);
    expect(existsSync("app/docs/mcp/other-apps/page.tsx")).toBe(true);
    expect(() => appInfo("unknown")).toThrow();
    expect(APPS_CHECKED).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("has the same parts in each guide", () => {
    for (const { id } of apps) {
      const titles = entry(`/docs/mcp/${id}`)?.sections.map(({ title }) => title);
      expect(titles).toEqual(
        expect.arrayContaining(["What you need", "Setup prompt", "Check that it works", "If something does not work", "Disconnect"]),
      );
      expect(titles?.some((title) => title.startsWith("Connect"))).toBe(true);
    }
  });

  it("offers a key only where the app takes one", () => {
    for (const { id, key } of apps) {
      const text = entry(`/docs/mcp/${id}`)?.sections.map(({ title }) => title).join() ?? "";
      expect(/API key|by editing the file/.test(text), id).toBe(key);
    }
  });

  it("never claims that every AI app works", () => {
    for (const { path, sections } of index)
      for (const { text } of sections) expect(text, path).not.toMatch(/works with (?:every|all|any) (?:AI|assistant)/i);
  });
});

describe("settings for apps", () => {
  it("uses the format of each app", () => {
    expect(claudeSignInCommand(url)).toBe(`claude mcp add --transport http --scope user taptrail ${url}\nclaude mcp login taptrail`);
    expect(grokCommand(url)).toBe(`grok mcp add --transport http taptrail ${url}`);
    expect(geminiCliCommand(url, PLACEHOLDER)).toBe(
      `gemini mcp add --scope user --transport http --header "Authorization: Bearer YOUR_KEY" taptrail ${url}`,
    );
    expect(codexConfig(url)).toBe(`[mcp_servers.taptrail]\nurl = "${url}"\nbearer_token_env_var = "TAPTRAIL_KEY"`);
    expect(JSON.parse(antigravityConfig(url)).mcpServers.taptrail).toEqual({
      serverUrl: url,
      headers: { Authorization: "Bearer YOUR_KEY" },
    });
    expect(JSON.parse(cursorConfig(url, true)).mcpServers.taptrail).toEqual({
      url,
      headers: { Authorization: "Bearer ${env:TAPTRAIL_KEY}" },
    });
    expect(JSON.parse(cursorConfig(url, false)).mcpServers.taptrail).toEqual({ url });
    expect(JSON.parse(copilotConfig(url, true)).mcpServers.taptrail).toEqual({
      type: "http",
      url,
      headers: { Authorization: "Bearer ${TAPTRAIL_KEY}" },
      tools: ["*"],
    });
  });

  it("holds no real key anywhere", () => {
    expect(JSON.stringify(index)).not.toMatch(/tt_[0-9A-Za-z]{8}/);
  });
});

describe("setup prompts", () => {
  const prompt = (selfService: boolean) => setupPrompt({ app: "App", endpoint: url, source: "https://example.com", steps: ["One"], selfService });

  it("keeps other servers, and keys out of chats and projects", () => {
    expect(prompt(true)).toMatch(/Keep every MCP server I already have/);
    expect(prompt(true)).toMatch(/never a file inside a project/);
    expect(prompt(true)).toMatch(/placeholder YOUR_KEY/);
    expect(prompt(true)).toMatch(/Never ask me for the key in this chat/);
    expect(prompt(false)).toMatch(/Never ask me for a password or an API key in this chat/);
  });

  it("is in every guide", () => {
    for (const { path } of pagesOf("app")) {
      const text = entry(path)?.sections.find(({ title }) => title === "Setup prompt")?.text;
      expect(text, path).toMatch(/Never ask me for .*in this chat/);
    }
  });
});

describe("example prompts", () => {
  it("covers each kind of request once", () => {
    const asks = promptGroups.flatMap((group) => group.prompts.map(({ ask }) => ask));
    expect(promptGroups).toHaveLength(8);
    expect(new Set(asks).size).toBe(asks.length);
    for (const ask of asks) for (const [address] of ask.matchAll(/https?:\/\/\S+/g)) expect(address).toMatch(/^https:\/\/example\.com/);
  });
});
