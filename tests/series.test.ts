import { describe, expect, it } from "vitest";
import { axisTicks, change, fillDays, toBars } from "@/lib/stats/series";

const days = (count: number) =>
  fillDays([], new Date("2026-01-01T00:00:00Z"), count).map((day) => ({
    ...day,
    clicks: 2,
    visitors: 1,
  }));

describe("toBars", () => {
  it("keeps a bar per day for 7 and 30 days", () => {
    expect(toBars(days(7))).toHaveLength(7);
    expect(toBars(days(30))).toHaveLength(30);
  });

  it("groups 90 days into weeks that end today and loses no clicks", () => {
    const series = days(90);
    const bars = toBars(series);
    expect(bars).toHaveLength(13);
    expect(bars.at(-1)?.to).toBe(series.at(-1)?.day);
    expect(bars[0].from).toBe(series[0].day);
    expect(bars.reduce((sum, bar) => sum + bar.clicks, 0)).toBe(180);
    expect(bars.reduce((sum, bar) => sum + bar.visitors, 0)).toBe(90);
  });
});

describe("axisTicks", () => {
  it.each([0, 1, 3, 4, 7, 36, 99, 100, 101, 662, 12_345])("covers %i with whole steps", (highest) => {
    const ticks = axisTicks(highest);
    expect(ticks[0]).toBe(0);
    expect(ticks.at(-1)).toBeGreaterThanOrEqual(Math.max(highest, 3));
    expect(ticks.length).toBeLessThanOrEqual(5);
    expect(ticks.every(Number.isInteger)).toBe(true);
  });
});

describe("change", () => {
  it("compares with the period before", () => {
    expect(change(15, 10)).toBe(50);
    expect(change(5, 10)).toBe(-50);
    expect(change(10, 10)).toBe(0);
    expect(change(3, 0)).toBeNull();
  });
});
