import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { allowed, CLICK_BURST } from "@/lib/security/rate-limit";

it("counts a lecture hall on one network, then no more than one a second", async () => {
  const key = randomUUID();
  const started = Date.now();
  const answers = await Promise.all(Array.from({ length: CLICK_BURST + 40 }, () => allowed("click", key)));
  const passed = answers.filter(Boolean).length;
  expect(passed).toBeGreaterThanOrEqual(CLICK_BURST);
  expect(passed).toBeLessThanOrEqual(CLICK_BURST + Math.ceil((Date.now() - started) / 1000) + 1);
});
