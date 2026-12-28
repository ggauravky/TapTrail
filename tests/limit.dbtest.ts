import { randomUUID } from "node:crypto";
import { Ratelimit } from "@upstash/ratelimit";
import { expect, it } from "vitest";
import { redis, redisKey } from "@/lib/redis";
import { allowed, CLICK_BURST, giveBack, takeAll, usedUp } from "@/lib/security/rate-limit";

it("counts a lecture hall on one network, then no more than one a second", async () => {
  const key = randomUUID();
  const started = Date.now();
  const answers = await Promise.all(Array.from({ length: CLICK_BURST + 40 }, () => allowed("click", key)));
  const passed = answers.filter(Boolean).length;
  expect(passed).toBeGreaterThanOrEqual(CLICK_BURST);
  expect(passed).toBeLessThanOrEqual(CLICK_BURST + Math.ceil((Date.now() - started) / 1000) + 1);
});

const day = () => new Ratelimit({ redis: redis(), limiter: Ratelimit.slidingWindow(200, "1 d"), prefix: redisKey("limit:createDay") });
const leftToday = async (key: string) => (await day().getRemaining(key)).remaining;

it("takes from all limits or from none, and gives uses back", async () => {
  const key = randomUUID();
  const all = ["createMinute", "createDay"] as const;
  // 10 a minute are allowed. The 15 refused ones must not count for the day.
  const answers = await Promise.all(Array.from({ length: 25 }, () => takeAll(all, key)));
  expect(answers.filter((answer) => answer === null)).toHaveLength(10);
  expect(answers.filter((answer) => answer === "createMinute")).toHaveLength(15);
  expect(await usedUp("createMinute", key)).toBe(true);
  expect(await leftToday(key)).toBe(190);
  await giveBack(all, key);
  expect(await usedUp("createMinute", key)).toBe(false);
  expect(await leftToday(key)).toBe(191);
  expect(await takeAll(all, key)).toBeNull();
});
