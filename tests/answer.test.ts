import { UnrecognizedActionError } from "next/dist/client/components/unrecognized-action-error";
import { redirect } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { answer } from "@/lib/answer";

const captured = vi.hoisted(() => vi.fn());
vi.mock("@/lib/sentry/browser", () => ({ captureError: captured }));

describe("the answer of a server action", () => {
  beforeEach(() => captured.mockClear());

  it("passes on what the action says", async () => {
    const reply = { ok: false, message: "This name is taken." };
    expect(await answer(Promise.resolve(reply))).toBe(reply);
    expect(captured).not.toHaveBeenCalled();
  });

  it.each([
    ["a lost connection", new TypeError("Failed to fetch"), /connection, then try again/],
    ["a failure on the server", new Error("An unexpected response was received"), /Try again in a moment/],
    ["a page from before an update", new UnrecognizedActionError("Not found"), /Reload the page, then try again/],
  ])("says what to do after %s, and tells Sentry", async (_, error, message) => {
    expect(await answer(Promise.reject(error))).toEqual({
      ok: false,
      message: expect.stringMatching(message),
      at: expect.any(Number),
    });
    expect(captured).toHaveBeenCalledWith(error, expect.objectContaining({ level: "warning" }));
  });

  it("leaves redirects to Next.js", async () => {
    await expect(answer((async () => redirect("/dashboard"))())).rejects.toThrow("NEXT_REDIRECT");
    expect(captured).not.toHaveBeenCalled();
  });
});
