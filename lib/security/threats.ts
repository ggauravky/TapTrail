/**
 * What Google Safe Browsing can say about an address, in words for the form.
 * Google's terms ask for careful wording and for a page to learn more.
 */
export const threats = {
  SOCIAL_ENGINEERING: {
    warning: "This address may be a phishing page that tricks people into giving away personal information.",
    more: { label: "About phishing", href: "https://support.google.com/webmasters/answer/6350487" },
  },
  MALWARE: {
    warning: "This address may harm the computers of people who open it.",
    more: { label: "About malware", href: "https://developers.google.com/search/docs/advanced/security/malware" },
  },
  UNWANTED_SOFTWARE: {
    warning: "This address may contain harmful programs.",
    more: { label: "About unwanted software", href: "https://www.google.com/about/company/unwanted-software-policy.html" },
  },
  POTENTIALLY_HARMFUL_APPLICATION: {
    warning: "This address may install harmful apps on a phone.",
    more: { label: "About malware", href: "https://developers.google.com/search/docs/advanced/security/malware" },
  },
} as const;

export type Threat = keyof typeof threats;

export const isThreat = (value: string): value is Threat => Object.hasOwn(threats, value);

export const ADVISORY = "https://developers.google.com/safe-browsing/v4/advisory";
