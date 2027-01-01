/** For next.config.ts: /@name as people type it, and as some apps rewrite it. */
export const BIO_PATHS = ["/@:name", "/%40:name"];

export const bioPath = (name: string) => `/@${name}`;
