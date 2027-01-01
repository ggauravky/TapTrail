import { expect, it } from "vitest";
import { BIO_STYLE } from "@/lib/bio/view";

it("puts the text of a card under its picture, also when the card is only wide", () => {
  const rule = /\.bio \.pic \.box\{([^}]*)\}/.exec(BIO_STYLE)?.[1];
  expect(rule).toContain("flex-direction:column");
});
