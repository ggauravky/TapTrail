import { describe, expect, it } from "vitest";
import { listedEmail } from "@/lib/admin/emails";
import { cleanDomain, domainsAbove, hostOf } from "@/lib/links/host";
import { codeFrom } from "@/lib/reports/reasons";

const address = (emailAddress: string, status = "verified") => ({ emailAddress, verification: { status } });

describe("who is an admin", () => {
  it("lets nobody in when the list is empty", () => {
    for (const list of ["", " ", ",", " , ,"]) {
      expect(listedEmail(list, [address("a@site.example"), address("")])).toBeNull();
    }
  });
  it("needs a verified address", () => {
    const list = "a@site.example";
    expect(listedEmail(list, [address("a@site.example", "unverified")])).toBeNull();
    expect(listedEmail(list, [address("a@site.example", "expired")])).toBeNull();
    expect(listedEmail(list, [{ emailAddress: "a@site.example", verification: null }])).toBeNull();
    expect(listedEmail(list, [])).toBeNull();
    expect(listedEmail(list, [address("a@site.example")])).toBe("a@site.example");
  });
  it("compares whole addresses, without upper and lower case", () => {
    const list = " Boss@Site.example , second@site.example ";
    expect(listedEmail(list, [address("BOSS@site.example")])).toBe("boss@site.example");
    for (const other of ["oss@site.example", "boss@site.example.evil.example", "boss+x@site.example", "boss@site"]) {
      expect(listedEmail(list, [address(other)])).toBeNull();
    }
  });
  it("never trusts Clerk's test addresses, whose code is public, on a live site", () => {
    const list = "boss+clerk_test@site.example";
    expect(listedEmail(list, [address(list)])).toBeNull();
    expect(listedEmail(list, [address(list)], { allowTestAddresses: true })).toBe(list);
  });
});

describe("blocked domains", () => {
  it("covers a domain and everything below it, but not lookalikes", () => {
    expect(domainsAbove("a.evil.example")).toEqual(["a.evil.example", "evil.example", "example"]);
    expect(domainsAbove("notevil.example")).not.toContain("evil.example");
  });
  it("reads hosts the way a browser does", () => {
    expect(hostOf("https://EVIL.example./x")).toBe("evil.example");
    expect(hostOf("http://0x7f.1/")).toBe("127.0.0.1");
  });
  it("cleans what an admin pastes", () => {
    expect(cleanDomain(" https://www.Evil.example/path?q=1 ")).toBe("evil.example");
    expect(cleanDomain("bücher.example")).toBe("xn--bcher-kva.example");
    for (const bad of ["", "com", "two words.example", "http://"]) expect(cleanDomain(bad)).toBeNull();
  });
});

describe("reported links", () => {
  const app = "https://tap.example";
  it("accepts a link or its name, only from this site", () => {
    expect(codeFrom("spring-menu", app)).toBe("spring-menu");
    expect(codeFrom(" https://tap.example/spring-menu?via=qr ", app)).toBe("spring-menu");
    expect(codeFrom("tap.example/x7Kp2Qa", app)).toBe("x7Kp2Qa");
    expect(codeFrom("https://usetaptrail.vercel.app/x7Kp2Qa", app)).toBe("x7Kp2Qa");
    for (const bad of ["", "https://other.example/x", "https://tap.example/a/b", "https://tap.example/", "a b"]) {
      expect(codeFrom(bad, app)).toBeNull();
    }
  });
});
