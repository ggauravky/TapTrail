import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Every address of TapTrail that the code mentions must have a page. A menu once went
 * live before its pages did, and people met "This trail ends here".
 */
const files = (pattern: string) => globSync(pattern).map((file) => file.replaceAll("\\", "/"));

const routes = files("app/**/{page,route}.{ts,tsx}").map((file) =>
  file
    .split("/")
    .slice(1, -1)
    .filter((part) => !/^\(.*\)$/.test(part)),
);

/** "*" stands for a part that is only known when the code runs. */
function hasRoute(path: string): boolean {
  const parts = path.split("/").filter(Boolean);
  return routes.some(
    (route) =>
      (route.length === parts.length || (route.at(-1)?.startsWith("[...") && parts.length >= route.length)) &&
      route.every((part, index) => part.startsWith("[") || part === parts[index] || parts[index] === "*"),
  );
}

const ADDRESS = /["'`](\/(?:dashboard|admin|docs|blog|privacy|terms|report|sign-in|sign-up)(?:\/(?:\$\{[^}]*\}|[\w-])+)*)\/?(?=["'`?#])/g;
const mentioned = new Map<string, string>();
for (const file of files("{app,components,lib}/**/*.{ts,tsx}")) {
  for (const [, address] of readFileSync(file, "utf8").matchAll(ADDRESS)) mentioned.set(address.replace(/\$\{[^}]*\}/g, "*"), file);
}

describe("links inside TapTrail", () => {
  it("finds the addresses and notices one without a page", () => {
    expect(mentioned.size).toBeGreaterThan(50);
    expect([...mentioned.keys()]).toEqual(expect.arrayContaining(["/dashboard/teams", "/docs/api", "/admin/teams"]));
    expect(hasRoute("/dashboard/links/*")).toBe(true);
    expect(hasRoute("/dashboard/not-a-page")).toBe(false);
  });

  it("all lead to a page", () => {
    expect([...mentioned].filter(([address]) => !hasRoute(address))).toEqual([]);
  });
});
