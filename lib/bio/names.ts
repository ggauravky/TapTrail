import { NAME_MAX, NAME_MIN } from "@/lib/bio/names-limits";
import { isReserved, RESERVED, type Checked } from "@/lib/links/code";
import { copiesBrand, readings } from "@/lib/links/lookalike";

export { NAME_MAX, NAME_MIN };

/**
 * How a name looks at a glance. Two names with the same shape cannot both exist, so
 * nobody can pass for "gokul" as "g0kul", "go-kul" or "GOKUL". Stored with every name:
 * a change here needs a migration for the old ones.
 */
export const shapeOf = (name: string) =>
  name
    .toLowerCase()
    .replaceAll("-", "")
    .replaceAll("0", "o")
    .replace(/[1i]/g, "l")
    .replaceAll("rn", "m")
    .replaceAll("vv", "w");

/** Cheap check before any lookup: could this be the name of a page at all? */
export const isNameShape = (name: string) => name.length <= NAME_MAX && /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(name) && name.length >= NAME_MIN;

const OFFICIAL = ["moderator", "official", "owner", "staff", "security", "helpdesk", "customer-care"];
const keptShapes = new Set([...RESERVED, ...OFFICIAL].map(shapeOf));

/** Refused anywhere in a name. */
const RUDE_PARTS = ["asshole", "bhenchod", "bhosdi", "bitch", "chutiya", "faggot", "fuck", "hitler", "madarchod", "nigga", "nigger", "whore"];
/** Refused only as a whole word, because ordinary names contain them. */
const RUDE_WORDS = new Set(["cunt", "nazi", "nazis", "porn", "pornhub", "pussy", "rape", "rapist", "shit", "slut", "sluts"]);

function isRude(name: string): boolean {
  const all = readings(name.replaceAll("-", ""));
  return (
    all.some((text) => RUDE_WORDS.has(text) || RUDE_PARTS.some((part) => text.includes(part))) ||
    name.split("-").some((word) => readings(word).some((text) => RUDE_WORDS.has(text)))
  );
}

export const NAME_TAKEN = "This name is taken, or looks too much like one that is. Choose another.";

/** Everything about a name that needs no database. */
export function checkName(input: string): Checked {
  const value = input.trim().replace(/^@/, "").toLowerCase();
  const no = (error: string): Checked => ({ ok: false, error });
  if (value.length < NAME_MIN || value.length > NAME_MAX) return no(`Use between ${NAME_MIN} and ${NAME_MAX} characters.`);
  if (!isNameShape(value)) return no("Use letters, numbers and single hyphens between them.");
  if (isReserved(value) || keptShapes.has(shapeOf(value)) || shapeOf(value).includes(shapeOf("taptrail"))) {
    return no("TapTrail keeps this name for itself. Choose another.");
  }
  if (isRude(value)) return no("TapTrail does not allow this name. Choose another.");
  const brand = copiesBrand(value);
  if (brand) return no(`This name could be mistaken for ${brand}. Choose another.`);
  return { ok: true, value };
}

/** Other names for someone whose wish is taken or not allowed. All of them pass checkName(). */
export function nameIdeas(typed: string): string[] {
  const base = typed
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, NAME_MAX - 6)
    .replace(/-+$/, "");
  if (!base) return [];
  return [base, `${base}-links`, `hey-${base}`, `${base}-page`, `its-${base}`, `${base}-online`.slice(0, NAME_MAX), `${base}-2`, `${base}-7`].filter((name) => {
    const checked = checkName(name);
    return checked.ok && checked.value !== typed;
  });
}
