export const UTM_FIELDS = ["source", "medium", "campaign"] as const;
export type Utm = Record<(typeof UTM_FIELDS)[number], string>;

function split(address: string) {
  const [, path, query, hash] = /^([^?#]*)(?:\?([^#]*))?(#[^]*)?$/.exec(address) ?? ["", address, "", ""];
  return { path, parts: query ? query.split("&") : [], hash: hash ?? "" };
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text.replaceAll("+", " "));
  } catch {
    return text;
  }
}

const nameOf = (part: string) => decode(part.split("=", 1)[0]);

export function readUtm(address: string): Utm {
  const { parts } = split(address);
  const read = (field: string) => {
    const part = parts.find((part) => nameOf(part) === `utm_${field}`);
    return part?.includes("=") ? decode(part.slice(part.indexOf("=") + 1)) : "";
  };
  return { source: read("source"), medium: read("medium"), campaign: read("campaign") };
}

/**
 * Sets or removes one UTM value. Works on the text rather than URLSearchParams,
 * which would rewrite the parameters that are already there.
 */
export function setUtm(address: string, field: keyof Utm, value: string): string {
  const { path, parts, hash } = split(address);
  const name = `utm_${field}`;
  const next = value ? `${name}=${encodeURIComponent(value.toWellFormed())}` : null;
  const at = parts.findIndex((part) => nameOf(part) === name);
  const kept = parts.filter((part, index) => index === at || nameOf(part) !== name);
  if (at >= 0) kept.splice(at, 1, ...(next ? [next] : []));
  else if (next) kept.push(next);
  return `${path}${kept.length > 0 ? `?${kept.join("&")}` : ""}${hash}`;
}
