import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * "sr-only" places an element absolutely. Without a positioned parent it leaves
 * the box that scrolls, makes the page much too long, and the browser scrolls
 * down to it as soon as its label is pressed.
 */
const files = ["components", "app"].flatMap((folder) =>
  readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => ({ name: `${folder}/${name.replaceAll("\\", "/")}`, code: readFileSync(`${folder}/${name}`, "utf8") })),
);
const positioned = /(^|[\s"`])(relative|sticky|fixed|absolute)(?=[\s"`])/;

describe("hidden inputs", () => {
  it("stay inside the button that they belong to", () => {
    const loose: string[] = [];
    for (const { name, code } of files) {
      for (const input of code.matchAll(/<input\b(?:(?!\/>)[\s\S])*?sr-only/g)) {
        const label = code.slice(code.lastIndexOf("<label", input.index), input.index);
        // The class of the label itself, also when it is a constant such as className={tile}.
        const named = /^<label[^>]*?className=\{(?:`\$\{)?(\w+)\}/.exec(label)?.[1];
        const own = named ? (new RegExp(`const ${named} =\\s*"([^"]*)"`).exec(code)?.[0] ?? "") : label;
        if (!positioned.test(own)) loose.push(`${name}:${code.slice(0, input.index).split("\n").length}`);
      }
    }
    expect(loose).toEqual([]);
  });
  it("cannot leave a box that scrolls", () => {
    const loose = files.flatMap(({ name, code }) =>
      [...code.matchAll(/(["`])(?:(?!\1)[^\n])*\boverflow(?:-y)?-auto(?:(?!\1)[^\n])*\1/g)]
        // A Preview is positioned by itself.
        .filter(([whole]) => !positioned.test(whole) && !whole.includes("[--view:"))
        .map((found) => `${name}:${code.slice(0, found.index).split("\n").length}`),
    );
    expect(loose).toEqual([]);
  });
});
