import { clientIp } from "@/lib/security/visitor";

/**
 * The part of an address that belongs to one connection. With IPv6 every home gets
 * billions of addresses that share their first half, so a limit on the whole address
 * would stop nobody. Counting visitors still uses the whole one.
 */
export function networkOf(ip: string): string {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return mapped[1];
  if (!ip.includes(":")) return ip;
  const [start, end] = ip.toLowerCase().split("::");
  const parts = (text: string | undefined) => (text ? text.split(":") : []);
  const [left, right] = [parts(start), parts(end)];
  const gap = end === undefined ? 0 : Math.max(0, 8 - left.length - right.length);
  const groups = [...left, ...Array<string>(gap).fill("0"), ...right];
  return `${groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

export const clientNetwork = (headers: Headers): string => networkOf(clientIp(headers));
