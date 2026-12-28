import { describe, expect, it } from "vitest";
import { checkAlias, isReserved } from "@/lib/links/code";
import { ideasFor, numbered, toName, withRandomEnd } from "@/lib/links/names";
import { INSTRUCTIONS } from "@/lib/mcp/instructions";

describe("names an assistant suggests", () => {
  it.each([
    ["portfolio", "portfolio"],
    ["My Résumé 2026!", "my-resume-2026"],
    ["  diwali_sale -- offers ", "diwali-sale-offers"],
    ["Gaurav's CV", "gauravs-cv"],
    ["x".repeat(80), "x".repeat(40)],
  ])("%s becomes %s", (idea, name) => {
    expect(toName(idea)).toBe(name);
    expect(checkAlias(name)).toEqual({ ok: true, value: name });
  });

  it.each(["", "ab", "!!!", "पोर्टफोलियो", "call +91 98765 43210", "9876543210", "id-1234-5678"])("%s becomes a random code", (idea) => {
    expect(toName(idea)).toBeNull();
  });

  it("always offers names that the website accepts too", () => {
    for (const name of ["portfolio", "x".repeat(50), `${"y".repeat(39)}-z`, "docs", "app"]) {
      const base = toName(name) ?? name;
      for (const idea of [...ideasFor(name, 2026), ...numbered(base), withRandomEnd(base)]) {
        expect(checkAlias(idea)).toEqual({ ok: true, value: idea });
        expect(isReserved(idea)).toBe(false);
      }
    }
  });
});

it("keeps the instructions short enough for older apps", () => expect(INSTRUCTIONS.length).toBeLessThanOrEqual(2048));
