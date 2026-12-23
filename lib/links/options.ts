import { readInstant } from "@/lib/links/expiry";

export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 100;
export const TAGS_MAX = 10;
export const TAG_LENGTH_MAX = 30;
const CLICKS_MAX = 1_000_000;

export type OptionErrors = Partial<
  Record<"tags" | "expiresAt" | "clickLimit" | "password", string>
>;

export type Options = {
  tags: string[];
  expiresAt: Date | null;
  clickLimit: number | null;
  /** Undefined keeps the current one, null removes it. */
  password: string | null | undefined;
};

type Current = { expiresAt: Date | null; clickLimit: number | null; totalClicks: number };

/** Lower case and single spaces, so "Menu" and "menu " are one tag. */
export const cleanTag = (input: string) =>
  input.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();

export function tagError(tag: string): string | null {
  if (tag.length > TAG_LENGTH_MAX) return `Keep each tag to ${TAG_LENGTH_MAX} characters.`;
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} _-]*$/u.test(tag)) {
    return "Tags can use letters, numbers, spaces and hyphens.";
  }
  return null;
}

/**
 * Reads the optional settings of a link from a form. A value that is already
 * saved stays valid, so an expired link can still have its address changed.
 */
export function readOptions(
  data: FormData,
  now: Date,
  current?: Current,
): { options: Options; errors: OptionErrors } {
  const errors: OptionErrors = {};
  const text = (name: string) => {
    const value = data.get(name);
    return typeof value === "string" ? value : "";
  };

  const tags = [
    ...new Set(
      data
        .getAll("tag")
        .filter((value) => typeof value === "string")
        .map(cleanTag)
        .filter(Boolean),
    ),
  ];
  if (tags.length > TAGS_MAX) errors.tags = `Use up to ${TAGS_MAX} tags.`;
  else errors.tags = tags.map(tagError).find((error) => error !== null) ?? undefined;

  let expiresAt: Date | null = null;
  // The local text only arrives alone when the browser did not work out the exact time.
  if (text("expiresAt") || text("expiresLocal")) {
    expiresAt = readInstant(text("expiresAt"));
    const time = expiresAt?.getTime();
    if (time === undefined) {
      errors.expiresAt = "Enter a full date and time.";
    } else if (time <= now.getTime() && time !== current?.expiresAt?.getTime()) {
      errors.expiresAt = "Choose a time in the future.";
    }
  }

  let clickLimit: number | null = null;
  const limit = text("clickLimit").trim();
  if (limit) {
    clickLimit = /^\d{1,7}$/.test(limit) ? Number(limit) : 0;
    if (clickLimit < 1 || clickLimit > CLICKS_MAX) {
      errors.clickLimit = "Enter a whole number from 1 to 1,000,000.";
    } else if (current && clickLimit !== current.clickLimit && clickLimit <= current.totalClicks) {
      errors.clickLimit = `This link already has ${current.totalClicks} clicks. Enter a higher number.`;
    }
  }

  const typed = text("password");
  const password = typed || (data.has("removePassword") ? null : undefined);
  if (password && password.length < PASSWORD_MIN) {
    errors.password = `Use at least ${PASSWORD_MIN} characters.`;
  } else if (password && password.length > PASSWORD_MAX) {
    errors.password = `Use ${PASSWORD_MAX} characters or fewer.`;
  }

  return { options: { tags, expiresAt, clickLimit, password }, errors };
}

export const hasErrors = (errors: object) => Object.values(errors).some(Boolean);
