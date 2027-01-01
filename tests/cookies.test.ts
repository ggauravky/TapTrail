import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { sectionId } from "@/lib/docs/section-id";

const read = (path: string) => readFileSync(path, "utf8");

it("leads from the cookie notice to the list on the privacy page", () => {
  const title = "Cookies and browser storage";
  expect(read("app/privacy/page.tsx")).toContain(`<Section title="${title}">`);
  expect(read("components/cookie-notice.tsx")).toContain(`/privacy#${sectionId(title)}`);
});

it("knows every place that saves something in a browser", () => {
  const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "app", "components", "lib", "proxy.ts", "instrumentation-client.ts"], { encoding: "utf8" })
    .split("\n")
    .filter((path) => /\.tsx?$/.test(path) && !path.includes("generated") && existsSync(path)); // Git lists a deleted file until the next commit.
  const saves = /"Set-Cookie"|cookies\(\)\)?\.set\(|cookies\.set\(|document\.cookie\s*=|(local|session)Storage\.setItem|indexedDB/;
  // A new one belongs into the table on the privacy page. Is it not strictly needed? Then the notice must ask first.
  expect(files.filter((path) => saves.test(read(path))).sort()).toEqual([
    "app/[code]/route.ts",
    "app/api/auth/callback/google/route.ts",
    "components/cookie-notice.tsx",
    "lib/landing/pending.ts",
    "lib/sign-in/passkey-actions.ts",
    "lib/teams/shown.ts",
  ]);
});

it("tells on the privacy page about the cookie of a pasted link", () => {
  const page = read("app/privacy/page.tsx");
  expect(page).toContain("The link you pasted, until you sign in");
  expect(page).toContain("`Up to ${PENDING_MINUTES} minutes`");
});
