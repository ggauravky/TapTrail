import { describe, expect, it } from "vitest";
import { everything, isDeletePhrase, isFiltered, listPath, readView, sameLinks, wordsOf } from "@/lib/links/list";

const read = (path: string) => readView(Object.fromEntries(new URL(path, "https://taptrail.test").searchParams));

describe("the address of the list", () => {
  it("is plain for the plain list", () => {
    expect(listPath(everything)).toBe("/dashboard/links");
    expect(readView({})).toEqual(everything);
  });

  it("survives a round trip", () => {
    const view = { q: "50% & more_#1", show: "off", tag: "a b", campaign: "01234567-89ab-7def-8123-456789abcdef", sort: "clicks", page: 3 } as const;
    expect(read(listPath(view))).toEqual(view);
  });

  it("turns nonsense into the plain list", () => {
    for (const page of ["0", "-1", "1.5", "abc", "1e99", "", "Infinity"]) expect(readView({ page }).page).toBe(1);
    expect(readView({ show: "constructor", sort: "__proto__", tag: { a: 1 }, q: 5 })).toEqual(everything);
    expect(readView({ q: ["one", "two"] }).q).toBe("one");
  });

  it("cleans and shortens a search", () => {
    expect(readView({ q: "  a\u0000\n b  " }).q).toBe("a b");
    expect(readView({ q: "x".repeat(5000) }).q).toHaveLength(100);
    expect(wordsOf("Red red BLUE")).toEqual(["red", "blue"]);
  });

  it("knows which views hold the same links", () => {
    expect(sameLinks(everything, { ...everything, page: 4, sort: "clicks" })).toBe(true);
    expect(sameLinks(everything, { ...everything, tag: "x" })).toBe(false);
    expect(isFiltered({ ...everything, show: "on" })).toBe(true);
  });
});

describe("the words before many links are deleted", () => {
  it("need the exact number", () => {
    for (const typed of ["delete 1200", " Delete  1200 ", "delete 1,200"]) expect(isDeletePhrase(typed, 1200)).toBe(true);
    for (const typed of ["delete", "1200", "delete 120", "delete 12000", "delete 1200 links", "", undefined, 1200, null]) {
      expect(isDeletePhrase(typed, 1200)).toBe(false);
    }
  });
});
