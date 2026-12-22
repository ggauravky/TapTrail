import type { Checked } from "@/lib/links/code";

const MAX_LENGTH = 2048;

/** Accepts only plain http and https addresses that lead away from TapTrail. */
export function checkDestination(input: string, appUrl: string): Checked {
  const text = input.trim();
  if (!text) return { ok: false, error: "Enter the address to shorten." };

  const hasHttp = /^https?:\/\//i.test(text);
  if (!hasHttp && /^[^/?#]*:(?!\d)/.test(text)) {
    return { ok: false, error: "Only http and https addresses can be shortened." };
  }

  let url: URL;
  try {
    url = new URL(hasHttp ? text : `https://${text}`);
  } catch {
    return { ok: false, error: "This address is not valid. Check it for typos." };
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, error: "Only http and https addresses can be shortened." };
  }
  if (url.username || url.password) {
    return { ok: false, error: "Remove the username or password from the address." };
  }
  const host = url.hostname.replace(/\.$/, "");
  if (!host.includes(".") && !host.startsWith("[")) {
    return { ok: false, error: "This address is not valid. Check it for typos." };
  }
  if (host === new URL(appUrl).hostname) {
    return { ok: false, error: "This already leads to TapTrail. Use the original address." };
  }
  if (url.href.length > MAX_LENGTH) {
    return { ok: false, error: `Use an address of ${MAX_LENGTH} characters or fewer.` };
  }
  return { ok: true, value: url.href };
}
