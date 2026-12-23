import { BlockList, isIP } from "node:net";

/** Addresses that only mean something inside one network, or nothing at all. */
const reserved = new BlockList();
for (const [address, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const) {
  reserved.addSubnet(address, bits, "ipv4");
}

const LOCAL_NAMES = /(?:^|\.)(?:localhost|localdomain|local|internal|intranet|lan|home|corp|private|home\.arpa)$/;

/**
 * True for this computer, home and company networks. Expects a host name from
 * URL(), which already turns forms such as 0x7f.1 and 2130706433 into 127.0.0.1.
 */
export function isPrivateHost(host: string): boolean {
  if (LOCAL_NAMES.test(host)) return true;
  const address = host.replace(/^\[|\]$/g, "");
  const version = isIP(address);
  if (version === 4) return reserved.check(address, "ipv4");
  // Public IPv6 addresses all start with 2 or 3. The others, and the ranges that
  // carry an IPv4 address inside, are local, reserved or a way around this check.
  if (version === 6) return !/^[23]/.test(address) || /^(?:2001:(?:0?:|db8:)|2002:)/.test(address);
  return false;
}
