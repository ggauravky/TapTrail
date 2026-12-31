import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createServer as createSocket } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/** `local` lets the tests use a server on this computer. Without it the real rules apply. */
const net = vi.hoisted(() => ({ local: false, dns: new Map<string, string[] | string>(), asked: [] as string[] }));

vi.mock("@/lib/env", () => ({ env: () => ({ NEXT_PUBLIC_APP_URL: "https://taptrail.test" }) }));
vi.mock("node:dns/promises", () => {
  const lookup = async (host: string) => {
    net.asked.push(host);
    const found = net.dns.get(host);
    if (!found || typeof found === "string") throw Object.assign(new Error("DNS"), { code: found ?? "ENOTFOUND" });
    return found.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }));
  };
  return { lookup, default: { lookup } };
});
vi.mock("@/lib/checks/address", async (load) => {
  const real = await load<typeof import("@/lib/checks/address")>();
  return {
    isPublicAddress: (address: string) => (net.local && address === "127.0.0.1") || real.isPublicAddress(address),
    // The test server cannot have port 80, so the port is left out of the check.
    mayVisit: (url: URL, own: string[]) => {
      const copy = new URL(url);
      if (net.local) copy.port = "";
      return real.mayVisit(copy, own);
    },
  };
});

const { isPublicAddress, mayVisit } = await vi.importActual<typeof import("@/lib/checks/address")>("@/lib/checks/address");
const { judge, visit } = await import("@/lib/checks/visit");

describe("which addresses our server may open", () => {
  it("refuses every private, local and reserved IP address", () => {
    for (const address of [
      "127.0.0.1", "127.9.9.9", "0.0.0.0", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "169.254.170.2",
      "100.64.0.1", "100.100.100.200", "168.63.129.16", "192.0.0.192", "198.18.0.1", "192.88.99.1", "224.0.0.1", "240.0.0.1", "255.255.255.255",
      "::", "::1", "::ffff:127.0.0.1", "::ffff:8.8.8.8", "::ffff:7f00:1", "0:0:0:0:0:ffff:0a00:1", "64:ff9b::a00:1", "64:ff9b:1::1", "fe80::1", "fe80::1%eth0", "fc00::1", "fd00:ec2::254", "fec0::1", "ff02::1",
      "2001::1", "2001:0:0a00:1::", "2001:0000:4136:e378::", "2001:10::1", "2001:db8::1", "2001:0db8::1", "2002:7f00:1::", "2002:a00:1::1", "3fff::1", "4000::1",
      "", "example.com", "1.2.3", "0x7f.1", "[::1]",
    ]) expect(isPublicAddress(address), address).toBe(false);
  });

  it("allows public ones", () => {
    for (const address of ["8.8.8.8", "1.1.1.1", "172.15.0.1", "172.32.0.1", "2606:4700::1111", "2a00:1450:4001::200e", "2001:4860:4860::8888"]) {
      expect(isPublicAddress(address), address).toBe(true);
    }
  });

  it("reads tricky spellings as the browser does", () => {
    const own = ["taptrail.test"];
    for (const text of [
      "http://2130706433/", "http://0x7f.1/", "http://0177.0.0.1/", "http://127.1/", "http://[::ffff:127.0.0.1]/", "http://[::1]/", "http://１２７.0.0.1/",
      "http://localhost/", "http://localhost./", "http://a.localhost/", "http://printer.local/", "http://metadata.google.internal/", "http://intranet/",
      "https://user:pass@example.com/", "https://user@example.com/", "ftp://example.com/", "file:///etc/passwd", "gopher://example.com/", "data:text/html,x", "javascript:alert(1)",
      "http://example.com:22/", "http://example.com:6379/", "https://taptrail.test/x", "https://taptrail.test./x",
    ]) expect(mayVisit(new URL(text), own), text).toBe(false);
    for (const text of ["https://example.com/", "http://example.com:8080/a?b=c#d", "https://münchen.example/", "http://8.8.8.8/", "https://[2606:4700::1111]/"]) {
      expect(mayVisit(new URL(text), own), text).toBe(true);
    }
  });
});

describe("what an answer means", () => {
  const result = (status: number, headers = {}) => judge({ status, headers }).result;
  it("calls only clear answers failed", () => {
    for (const status of [200, 204, 206, 304]) expect(result(status)).toBe("ok");
    for (const status of [404, 410, 500, 502, 504, 521, 522, 526]) expect(result(status)).toBe("failed");
    for (const status of [400, 401, 403, 405, 406, 408, 418, 429, 451, 501, 503, 999, 0]) expect(result(status)).toBe("unknown");
    expect(result(404, { "cf-mitigated": "challenge" })).toBe("unknown");
  });
});

describe("a visit", () => {
  let server: Server;
  let port = 0;
  let seen: { method?: string; url?: string; host?: string; headers: Record<string, unknown> }[] = [];
  let reply: RequestListener = (_, response) => void response.end("hello");
  const at = (path = "/", host = "site.example") => `http://${host}:${port}${path}`;
  const send = (status: number, headers = {}): RequestListener => (_, response) => void response.writeHead(status, headers).end();

  beforeAll(async () => {
    server = createServer((request, response) => {
      seen.push({ method: request.method, url: request.url, host: request.headers.host, headers: request.headers });
      reply(request, response);
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });
  beforeEach(() => {
    net.local = true;
    net.dns.clear();
    net.dns.set("site.example", ["127.0.0.1"]);
    net.asked = [];
    seen = [];
  });

  it("asks only for the headers, says who it is, and sends nothing else", async () => {
    reply = send(200);
    expect(await visit(at("/page?a=1#part"))).toEqual({ result: "ok", reason: null, status: 200 });
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ method: "HEAD", url: "/page?a=1", host: `site.example:${port}` });
    expect(Object.keys(seen[0].headers).sort()).toEqual(["accept", "accept-language", "connection", "host", "user-agent"]);
    expect(seen[0].headers["user-agent"]).toContain("TapTrail-LinkCheck");
  });

  it("asks again with GET before it says that something is wrong", async () => {
    reply = (request, response) => void response.writeHead(request.method === "HEAD" ? 404 : 200).end();
    expect((await visit(at())).result).toBe("ok");
    expect(seen.map((one) => one.method)).toEqual(["HEAD", "GET"]);
    reply = send(404);
    expect(await visit(at())).toEqual({ result: "failed", reason: "gone", status: 404 });
    reply = send(403);
    expect(await visit(at())).toEqual({ result: "unknown", reason: "refused", status: 403 });
  });

  it("never opens a name that leads to a private address, not even one of several", async () => {
    net.local = false;
    for (const addresses of [["127.0.0.1"], ["10.0.0.5"], ["8.8.8.8", "169.254.169.254"], ["::1"], ["::ffff:10.0.0.1"], []]) {
      net.dns.set("trap.example", addresses);
      expect(await visit("http://trap.example/")).toEqual({ result: "unknown", reason: "address", status: null });
    }
    expect(await visit("http://127.0.0.1/")).toMatchObject({ reason: "address" });
    expect(seen).toEqual([]);
  });

  it("checks each redirect again and stops before it connects", async () => {
    net.dns.set("inside.example", ["10.0.0.5"]);
    for (const to of ["http://169.254.169.254/latest/meta-data/", "http://[::1]/", "http://localhost/", "http://inside.example/", "file:///etc/passwd", "//0x7f.1/", "https://taptrail.test/abc", "http://a:b@site.example/"]) {
      seen = [];
      reply = send(302, { location: to });
      expect(await visit(at()), to).toMatchObject({ result: "unknown", reason: "address" });
      expect(seen.every((one) => one.host === `site.example:${port}`), to).toBe(true);
    }
  });

  it("looks a name up once for each step and connects to that very address", async () => {
    reply = send(404);
    await visit(at());
    // HEAD and GET, but one lookup: a second answer of DNS is never used.
    expect(seen).toHaveLength(2);
    expect(net.asked).toEqual(["site.example"]);
  });

  it("follows normal redirects, and gives up on endless ones", async () => {
    net.dns.set("new.example", ["127.0.0.1"]);
    reply = (request, response) =>
      void (request.url === "/old" ? response.writeHead(301, { location: at("/new", "new.example") }) : response.writeHead(200)).end();
    expect((await visit(at("/old"))).result).toBe("ok");
    expect(seen.map((one) => one.host)).toEqual([`site.example:${port}`, `new.example:${port}`]);
    seen = [];
    reply = send(302, { location: "/again" });
    expect(await visit(at())).toMatchObject({ result: "unknown", reason: "redirects" });
    expect(seen.length).toBeLessThanOrEqual(6);
  });

  it("tells a missing name from trouble with DNS", async () => {
    expect(await visit("https://missing.example/")).toEqual({ result: "failed", reason: "domain", status: null });
    net.dns.set("later.example", "EAI_AGAIN");
    expect(await visit("https://later.example/")).toMatchObject({ result: "unknown", reason: "connection" });
  });

  it("does not load an endless page", async () => {
    let sent = 0;
    reply = (request, response) => {
      if (request.method === "HEAD") return void response.writeHead(500).end();
      const timer = setInterval(() => (sent += 65_536) && response.write(Buffer.alloc(65_536)), 1);
      response.on("close", () => clearInterval(timer));
    };
    expect((await visit(at())).result).toBe("ok");
    await new Promise((done) => setTimeout(done, 100));
    const before = sent;
    await new Promise((done) => setTimeout(done, 100));
    expect(sent).toBe(before);
  });

  it("refuses huge headers, broken answers and closed ports without a wrong alarm", async () => {
    reply = send(200, { "x-big": "a".repeat(40_000) });
    expect(await visit(at())).toMatchObject({ result: "unknown", reason: "connection" });
    const noise = createSocket((socket) => socket.on("error", () => {}).write("not http at all\r\n\r\n", () => socket.destroy())).listen(0, "127.0.0.1");
    await new Promise((done) => noise.once("listening", done));
    const other = (noise.address() as AddressInfo).port;
    const start = Date.now();
    expect(await visit(`http://site.example:${other}/`)).toMatchObject({ result: "unknown" });
    expect(Date.now() - start).toBeLessThan(2000);
    await new Promise((done) => noise.close(done));
    expect(await visit(`http://site.example:${other}/`)).toMatchObject({ result: "unknown", reason: "connection" });
  });

  it("stops waiting for a site that never answers", { timeout: 20_000 }, async () => {
    reply = () => {};
    const start = Date.now();
    expect(await visit(at())).toEqual({ result: "unknown", reason: "timeout", status: null });
    expect(Date.now() - start).toBeLessThan(13_500);
  });
});
