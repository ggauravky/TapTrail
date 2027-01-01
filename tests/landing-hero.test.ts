import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkAddress } from "@/lib/links/address";
import { checkDestination } from "@/lib/links/destination";

describe("the box for a long link on the landing page", () => {
  it.each(["https://github.com/ann/recipe-app?tab=readme", "github.com", "", "hello", "javascript:alert(1)", "https://ann:pw@site.example", "https://own.example/x", `https://site.example/${"a".repeat(2048)}`])(
    "answers %j like the server",
    (input) => {
      expect(checkAddress(input, ["own.example"])).toEqual(checkDestination(input, ["own.example"]));
    },
  );

  it("leaves private networks to the server, which still refuses them", () => {
    expect(checkAddress("http://192.168.1.1", [])).toMatchObject({ ok: true });
    expect(checkDestination("http://192.168.1.1", [])).toMatchObject({ ok: false });
  });

  it("is sent by POST, so the address never gets into a URL, not even without scripts", () => {
    const source = readFileSync("components/landing/hero-stage.tsx", "utf8");
    // React sends a form with a server action by POST. An address as the action would mean GET.
    expect(source.match(/<form[^>]*>/g)).toEqual(["<form action={sendPlain} noValidate onSubmit={shorten}>"]);
    expect(source).toContain("useActionState(keepLinkPlain, {})");
    expect(source).not.toMatch(/push\([^)]*address/);
  });
});
