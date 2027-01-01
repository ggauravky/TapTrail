import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkName } from "@/lib/bio/names";
import { allClicks, campaign, clicksThisWeek, clicksWeekBefore, fileRows, links, openDay, person, sum, toSeries, total } from "@/lib/landing/sample";
import { checkAddress } from "@/lib/links/address";
import { checkAlias } from "@/lib/links/code";

describe("the sample data of the landing page", () => {
  it("adds up for every link", () => {
    for (const link of links) {
      expect(link.days).toHaveLength(30);
      for (const rows of [link.places, link.devices, link.sources]) {
        expect(sum(rows.map(({ clicks }) => clicks)), link.name).toBe(total(link));
        expect(rows.map(({ clicks }) => clicks)).toEqual(rows.map(({ clicks }) => clicks).toSorted((a, b) => b - a));
      }
    }
  });

  it("gives the numbers that the texts mention", () => {
    expect(links.map(total)).toEqual([241, 117, 64]);
    expect(allClicks).toBe(422);
    expect([clicksThisWeek, clicksWeekBefore]).toEqual([42, 31]);
    expect(campaign.clicks).toBe(181);
  });

  it("uses names and addresses that TapTrail would accept, and that belong to nobody", () => {
    for (const link of links) {
      expect(checkAlias(link.name)).toMatchObject({ ok: true });
      expect(new URL(`https://${link.destination}`).hostname).toMatch(/\.example$/);
    }
    expect(checkName(person.page)).toMatchObject({ ok: true });
  });

  it("has one mistake in the file, and TapTrail finds it", () => {
    for (const { name } of fileRows) expect(checkAlias(name)).toMatchObject({ ok: true });
    const problems = fileRows.flatMap(({ name, destination }) => {
      const checked = checkAddress(destination, []);
      return checked.ok ? [] : [[name, checked.error]];
    });
    expect(problems).toEqual([["kids-clay", "This address is not valid. Check it for typos."]]);
  });

  it("makes days that follow each other", () => {
    const series = toSeries(openDay.days);
    expect([series[0].day, series[29].day]).toEqual(["2026-11-01", "2026-11-30"]);
    for (const { clicks, visitors } of series) expect(visitors).toBeLessThanOrEqual(clicks);
  });
});

const css = readFileSync("app/globals.css", "utf8");
const colours = (selector: string) => {
  const start = css.indexOf(`\n${selector} {`);
  return new Map([...css.slice(start, css.indexOf("\n}", start)).matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map(([, name, hex]) => [name, hex]));
};
const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const part = parseInt(hex.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [high, low] = [light(a), light(b)].toSorted((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

describe.each([":root", ".dark"])("the landing colours in %s", (selector) => {
  const all = colours(selector);
  const get = (name: string) => {
    const hex = name.startsWith("#") ? name : all.get(name);
    if (!hex) throw new Error(`${selector} has no ${name}`);
    return hex;
  };

  it.each([
    ["foreground", "landing"],
    ["muted-foreground", "landing"],
    ["trail", "landing"],
    ["#ffffff", "landing-green"],
    ["landing-green-soft", "landing-green"],
    ["#ffffff", "landing-night"],
    ["landing-night-soft", "landing-night"],
    ["landing-sun-ink", "landing-sun"],
    ["foreground", "trail-tint"],
    ["muted-foreground", "trail-tint"],
    ["trail", "trail-tint"],
    ["trail", "card"],
    ["muted-foreground", "card"],
    ["muted-foreground", "muted"],
    ["destructive", "card"],
  ])("keeps %s readable on %s", (text, ground) => {
    expect(contrast(get(text), get(ground))).toBeGreaterThanOrEqual(4.5);
  });
});
