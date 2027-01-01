export const TOKENS_MAX = 10;
export const TOKEN_NAME_MAX = 40;
/** How long a key may live, in days. Zero is without an end. */
export const LIFETIMES = [30, 90, 365, 0] as const;
export type Lifetime = (typeof LIFETIMES)[number];
/** Shown in the documentation too. The numbers that count are in lib/security/rate-limit.ts. */
export const PER_MINUTE = 60;
export const PER_DAY = 1000;
export const NEW_LINKS_PER_DAY = 100;
export const PAGE_MAX = 100;
