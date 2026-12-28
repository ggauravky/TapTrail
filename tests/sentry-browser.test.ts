import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(() => ({ captureException: vi.fn(), start: vi.fn() }));
vi.mock("@/lib/sentry/start", () => ({
  start: () => {
    sent.start();
    return { captureException: sent.captureException, captureRouterTransitionStart: vi.fn() };
  },
}));

describe("Sentry in the browser", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    const events = new EventTarget();
    vi.stubGlobal("window", events);
    vi.stubGlobal("document", { readyState: "loading" });
  });

  it("waits for the page, and then starts once", async () => {
    const { loadSentry, watchErrors } = await import("@/lib/sentry/browser");
    watchErrors();
    expect(sent.start).not.toHaveBeenCalled();
    await Promise.all([loadSentry(), loadSentry()]);
    expect(sent.start).toHaveBeenCalledTimes(1);
  });

  it("loses no error that happens before it has started", async () => {
    const { captureError, loadSentry, watchErrors } = await import("@/lib/sentry/browser");
    watchErrors();
    const early = new Error("Early");
    window.dispatchEvent(Object.assign(new Event("error"), { error: early }));
    captureError("caught", { level: "warning" });
    await loadSentry();
    expect(sent.captureException.mock.calls).toEqual([[early], ["caught", { level: "warning" }]]);
    captureError("later");
    expect(sent.captureException).toHaveBeenLastCalledWith("later");
  });

  it("is not in the first scripts of any page", () => {
    const files = ["app", "components"].flatMap((folder) =>
      readdirSync(folder, { recursive: true, encoding: "utf8" }).filter((file) => /\.tsx?$/.test(file)).map((file) => join(folder, file)),
    );
    const direct = [...files, "instrumentation-client.ts", "lib/answer.ts"].filter((file) =>
      readFileSync(file, "utf8").includes("@sentry/nextjs"),
    );
    expect(direct).toEqual([]);
  });
});
