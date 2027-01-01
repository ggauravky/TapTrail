import { z } from "zod";
import { PAGE_MAX } from "@/lib/api/limits";
import { RANGES } from "@/lib/stats/series";

/** What the API accepts. The finer rules are the same as on the website, in lib/links. */
const destination = z.string("The destination must be a text.").min(1, "Enter an address.");
const settings = {
  tags: z.array(z.string("Each tag must be a text."), "Tags must be a list of texts."),
  expires_at: z.string('Write the time like "2027-05-01T18:00:00Z".').nullable(),
  click_limit: z.int("The click limit must be a whole number.").nullable(),
  password: z.string("The password must be a text.").min(1, "The password must not be empty. Use null for none.").nullable(),
  campaign_id: z.uuid("This is not the id of a campaign.").nullable(),
};
const object = "Send a JSON object.";

export const newLinkSchema = z.strictObject(
  { destination, name: z.string("The name must be a text.").min(1, "The name must not be empty. Leave it out for a random one.").optional(), ...z.object(settings).partial().shape },
  { error: (issue) => (issue.code === "invalid_type" ? object : undefined) },
);
export const changeSchema = z
  .strictObject({ destination, active: z.boolean("Active must be true or false."), ...settings }, { error: (issue) => (issue.code === "invalid_type" ? object : undefined) })
  .partial()
  .refine((change) => Object.keys(change).length > 0, "Name at least one thing to change.");
export type LinkChange = z.infer<typeof changeSchema>;

export const listSchema = z.strictObject({
  limit: z.coerce.number("The limit must be a number.").int("The limit must be a whole number.").min(1, "The limit must be at least 1.").max(PAGE_MAX, `The limit can be up to ${PAGE_MAX}.`).default(20),
  cursor: z.string().max(200).optional(),
  name: z.string().max(100).optional(),
  tag: z.string().max(100).optional(),
  campaign_id: settings.campaign_id.unwrap().optional(),
});
export const statsSchema = z.strictObject({
  days: z
    .enum(RANGES.map(String) as [string, ...string[]], `The days must be ${RANGES.join(", ").replace(/, (\d+)$/, " or $1")}.`)
    .default("30")
    .transform((days) => RANGES.find((range) => String(range) === days) ?? 30),
});
