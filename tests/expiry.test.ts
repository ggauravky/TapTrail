import { afterEach, describe, expect, it } from "vitest";
import { readInstant, toInstant, toLocalInput } from "@/lib/links/expiry";
import { readOptions } from "@/lib/links/options";

const zone = process.env.TZ;
afterEach(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

describe("expiry times", () => {
  it.each([
    ["Asia/Kolkata", "2026-12-25T04:30:00.000Z"],
    ["America/New_York", "2026-12-25T15:00:00.000Z"],
    ["Pacific/Kiritimati", "2026-12-24T20:00:00.000Z"],
    ["UTC", "2026-12-25T10:00:00.000Z"],
  ])("mean 10:00 on the owner's clock in %s", (tz, instant) => {
    process.env.TZ = tz;
    expect(toInstant("2026-12-25T10:00", null)).toBe(instant);
    expect(toLocalInput(instant)).toBe("2026-12-25T10:00");
  });

  it("use the offset of that day, not of today", () => {
    process.env.TZ = "Europe/Berlin";
    expect(toInstant("2027-01-10T12:00", null)).toBe("2027-01-10T11:00:00.000Z");
    expect(toInstant("2027-07-10T12:00", null)).toBe("2027-07-10T10:00:00.000Z");
  });

  it("do not move when the form is saved again, even in the hour that happens twice", () => {
    process.env.TZ = "Europe/Berlin";
    // Clocks go back on 31 October 2027: 02:30 comes at 00:30 and again at 01:30 UTC.
    for (const stored of ["2027-10-31T00:30:00.000Z", "2027-10-31T01:30:00.000Z"]) {
      expect(toLocalInput(stored)).toBe("2027-10-31T02:30");
      expect(toInstant(toLocalInput(stored), stored)).toBe(stored);
    }
  });

  it("are only accepted with a time zone", () => {
    expect(readInstant("2026-12-25T10:00:00+05:30")?.toISOString()).toBe("2026-12-25T04:30:00.000Z");
    for (const text of ["2026-12-25T10:00", "2026-12-25", "25 December 2026", "2026-13-01T00:00Z", ""]) {
      expect(readInstant(text)).toBeNull();
    }
  });

  it("are never dropped without a word when only the local text arrives", () => {
    const data = new FormData();
    data.set("expiresAt", "");
    data.set("expiresLocal", "2026-12-25T10:00");
    expect(readOptions(data, new Date("2026-12-23T00:00:00Z")).errors.expiresAt).toMatch(/full date/);
  });
});
