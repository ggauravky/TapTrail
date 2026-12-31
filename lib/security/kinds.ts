import type { Rule } from "@/lib/security/rate-limit";

/** Every limit, and what is refused for another reason. `level`: whether it points to an attack or only to a busy person. */
export const kinds = {
  flood: { name: "Request floods", text: "One network sent far too many requests. Stopped before the database.", level: "attack" },
  miss: { name: "Code guessing", text: "One network tried many short links that do not exist.", level: "attack" },
  wrongPassword: { name: "Wrong link passwords", text: "A wrong password was entered for a locked link.", level: "attack" },
  password: { name: "Password limit reached", text: "One network was stopped after 10 tries on one link.", level: "attack" },
  passwordLink: { name: "Password attacks on a link", text: "Very many wrong tries from different networks. The link is shut for up to ten minutes.", level: "attack" },
  wrongKey: { name: "Wrong API keys", text: "One network was stopped after many wrong keys or tokens.", level: "attack" },
  signIn: { name: "Too many sign-ins", text: "One network started more than 300 sign-ins in ten minutes.", level: "attack" },
  signInFailed: { name: "Failed sign-ins", text: "Google or TapTrail did not finish a sign-in. Many of them mean that something is broken.", level: "attack" },
  passkey: { name: "Too many passkey sign-ins", text: "One network started more than 300 sign-ins with a passkey in ten minutes.", level: "attack" },
  passkeyFailed: { name: "Passkeys refused", text: "A passkey was removed, belongs to another site or did not match.", level: "attack" },
  register: { name: "Too many new apps", text: "One network registered too many AI apps.", level: "attack" },
  badAddress: { name: "Dangerous addresses refused", text: "Someone tried to shorten an address that is listed as harmful or blocked here.", level: "attack" },
  browserCheck: { name: "Browser check not passed", text: "Often only an ad blocker. Such people may make fewer links.", level: "attack" },
  adminPage: { name: "Admin pages refused", text: "Someone who is not an admin opened an address under /admin.", level: "attack" },
  report: { name: "Too many reports", text: "One visitor sent several reports.", level: "attack" },
  uncheckedReport: { name: "Unchecked reports refused", text: "Reports without a browser check, over the limit of one visitor.", level: "attack" },
  uncheckedReports: { name: "Unchecked reports paused", text: "Too many reports without a browser check from everyone together.", level: "attack" },
  click: { name: "Clicks not counted", text: "One network opened the same link so often that its visits were left out. They still reached the page.", level: "attack" },
  image: { name: "Picture views refused", text: "One network opened one picture more than 600 times in ten minutes.", level: "attack" },
  createMinute: { name: "New links: 10 a minute", text: "An account made links too fast.", level: "busy" },
  createDay: { name: "New links: 200 a day", text: "An account reached its links for one day.", level: "busy" },
  uncheckedMinute: { name: "Unchecked links: 3 a minute", text: "Links without a browser check, too fast.", level: "busy" },
  uncheckedDay: { name: "Unchecked links: 30 a day", text: "Links without a browser check, for one day.", level: "busy" },
  change: { name: "Link changes", text: "An account changed links more than 60 times a minute.", level: "busy" },
  qr: { name: "QR styles saved", text: "An account saved more than 30 styles a minute.", level: "busy" },
  imageDay: { name: "New images", text: "An account reached 30 images in one day.", level: "busy" },
  export: { name: "Exports", text: "An account downloaded more than 10 files a minute.", level: "busy" },
  mcp: { name: "Assistant requests", text: "One key or app sent more than 60 requests a minute.", level: "busy" },
  mcpDay: { name: "Assistant links", text: "An account reached 100 links a day through assistants.", level: "busy" },
  keyDay: { name: "New API keys", text: "An account made 20 keys in one day.", level: "busy" },
  uncheckedKeyDay: { name: "Unchecked API keys", text: "Keys without a browser check, over two a day.", level: "busy" },
  check: { name: "Link checks", text: "An account pressed “Check now” more than 20 times in ten minutes.", level: "busy" },
  checkSite: { name: "Checks of one site", text: "Everyone together checked one website more than 30 times in ten minutes.", level: "busy" },
  passkeyChange: { name: "Passkey changes", text: "An account changed its passkeys more than 30 times an hour.", level: "busy" },
  admin: { name: "Admin changes", text: "An admin made more than 30 changes a minute.", level: "busy" },
} as const satisfies Record<Rule | "flood" | "wrongPassword" | "signInFailed" | "passkeyFailed" | "badAddress" | "browserCheck" | "adminPage", { name: string; text: string; level: "attack" | "busy" }>;

export type SecurityKind = keyof typeof kinds;
export const isKind = (text: string): text is SecurityKind => Object.hasOwn(kinds, text);
