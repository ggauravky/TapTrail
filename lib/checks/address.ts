import { BlockList, isIP } from "node:net";
import { isPrivateHost } from "@/lib/links/private-host";

/**
 * Which addresses TapTrail's own servers may open. Stricter than the rule for new
 * links, because here our server connects and not the visitor's browser.
 */

/** Special ranges that isPrivateHost() leaves open. BlockList compares numbers, so spelling does not matter. */
const special = new BlockList();
special.addSubnet("192.31.196.0", 24, "ipv4");
special.addSubnet("192.52.193.0", 24, "ipv4");
special.addSubnet("192.88.99.0", 24, "ipv4");
special.addSubnet("192.175.48.0", 24, "ipv4");
/** Azure's internal helper has a public looking address. */
special.addAddress("168.63.129.16", "ipv4");
/** Teredo, ORCHID, benchmarks, documentation and 6to4. Several carry an IPv4 address inside. */
special.addSubnet("2001::", 23, "ipv6");
special.addSubnet("2001:db8::", 32, "ipv6");
special.addSubnet("2002::", 16, "ipv6");
special.addSubnet("2620:4f:8000::", 48, "ipv6");
special.addSubnet("3fff::", 20, "ipv6");
const global6 = new BlockList();
global6.addSubnet("2000::", 3, "ipv6");

/** For an IP address, as DNS or a socket gives it. Anything else is not public. */
export function isPublicAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 0 || address.includes("%") || isPrivateHost(address)) return false;
  if (version === 4) return !special.check(address, "ipv4");
  return global6.check(address, "ipv6") && !special.check(address, "ipv6");
}

const PORTS = new Set(["", "80", "443", "8080", "8443"]);

/** May this address be opened, as far as its text says? Its IP addresses are checked after DNS. */
export function mayVisit(url: URL, own: readonly string[]): boolean {
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (url.username || url.password || !PORTS.has(url.port)) return false;
  const host = url.hostname.replace(/\.$/, "").replace(/^\[|\]$/g, "");
  if (isIP(host)) return isPublicAddress(host);
  return host.includes(".") && !isPrivateHost(host) && !own.includes(host);
}
