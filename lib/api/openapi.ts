import { NEW_LINKS_PER_DAY, PAGE_MAX, PER_DAY, PER_MINUTE } from "@/lib/api/limits";
import { RANGES } from "@/lib/stats/series";

const text = { type: "string" } as const;
const whole = { type: "integer" } as const;
const maybe = (type: string, format?: string) => ({ type: [type, "null"], ...(format && { format }) });
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: object, example?: object) => ({ "application/json": { schema, ...(example && { example }) } });
const object = (properties: Record<string, object>, required = Object.keys(properties)) => ({ type: "object", required, properties });
const list = (items: object) => ({ type: "array", items });

const link = {
  id: "0197a3c2-5d1e-7c44-9a02-3f5b8c6d7e10", name: "spring-sale", short_url: "https://usetaptrail.vercel.app/spring-sale", destination: "https://shop.example/spring", state: "on", clicks: 42,
  tags: ["spring"], expires_at: null, click_limit: null, has_password: false, campaign_id: null, created_at: "2027-03-01T09:00:00.000Z",
};

const settings = {
  tags: { ...list(text), maxItems: 10, description: "Up to 10 tags of 30 characters." },
  expires_at: { ...maybe("string", "date-time"), description: "The link stops at this time. With a time zone, for example 2027-05-01T18:00:00Z." },
  click_limit: { ...maybe("integer"), minimum: 1, maximum: 1_000_000, description: "The link stops after this many clicks." },
  password: { ...maybe("string"), minLength: 6, maxLength: 100, writeOnly: true, description: "Visitors have to enter it. It is never sent back." },
  campaign_id: { ...maybe("string", "uuid"), description: "One of your campaigns." },
};

const errors: Record<string, string> = {
  400: "The request cannot be read: no JSON, or a wrong Idempotency-Key.",
  401: "The key is missing, wrong, expired or revoked.",
  403: "The key may only read, or the account is blocked.",
  404: "It does not exist, or the key cannot reach it.",
  409: "The name is taken, or the first request with this Idempotency-Key is still running.",
  413: "The request is longer than 16 KB.",
  422: "A value does not work. `field` says which one.",
  429: "A limit is reached. `Retry-After` says how many seconds to wait.",
  500: "Something went wrong at TapTrail.",
  503: "TapTrail paused the API or new links, or cannot save right now.",
};
const withErrors = (good: object, codes: number[]) => ({
  ...good,
  ...Object.fromEntries([401, 429, 500, 503, ...codes].sort().map((code) => [code, { description: errors[code], content: json(ref("Error")) }])),
});
const good = (description: string, schema: object, example?: object) => ({
  description,
  headers: Object.fromEntries(["RateLimit-Limit", "RateLimit-Remaining", "RateLimit-Reset"].map((name) => [name, { schema: whole }])),
  content: json(schema, example),
});
const id = { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } };
const days = { name: "days", in: "query", description: "The period, counted back from today in UTC.", schema: { type: "integer", enum: [...RANGES], default: 30 } };
const query = (name: string, description: string, schema: object = text) => ({ name, in: "query", description, schema });

const statsOf = (owner: string) => ({
  ...object({
    [owner]: { type: "string", format: "uuid" }, days: whole, clicks: whole, clicks_before: { ...whole, description: "Clicks in the period before, which is as long." },
    daily_visitors: { type: "number", description: "Average unique visitors on days with clicks. People cannot be added up over days." }, bots: { ...whole, description: "Not part of the clicks." },
    by_day: list(object({ day: { type: "string", format: "date" }, clicks: whole, visitors: whole })),
    ...Object.fromEntries(["countries", "devices", "browsers", "systems", "sources", "referrers"].map((name) => [name, list(ref("Share"))])),
  }),
});

/** The whole API as an OpenAPI 3.1 document. tests/api.test.ts compares it with the routes. */
export const openapi = (server: string) => ({
  openapi: "3.1.0",
  info: {
    title: "TapTrail API",
    version: "1",
    description: `Make and change short links, and read their numbers. Limits: ${PER_MINUTE} requests a minute for each key, ${PER_DAY.toLocaleString("en")} requests a day for each account or team, and ${NEW_LINKS_PER_DAY} new links a day together with AI assistants.`,
  },
  servers: [{ url: new URL("/api/v1", server).href }],
  security: [{ key: [] }],
  paths: {
    "/links": {
      get: {
        operationId: "listLinks", summary: "List links", description: "The newest first. Send `next_cursor` as `cursor` for the next page.",
        parameters: [
          query("limit", "Links on one page.", { type: "integer", minimum: 1, maximum: PAGE_MAX, default: 20 }), query("cursor", "Where the last page ended."),
          query("name", "Only the link with exactly this name, in any capitals."), query("tag", "Only links with this tag."), query("campaign_id", "Only links in this campaign.", { type: "string", format: "uuid" }),
        ],
        responses: withErrors({ 200: good("One page of links.", object({ data: list(ref("Link")), next_cursor: maybe("string") }), { data: [link], next_cursor: null }) }, [422]),
      },
      post: {
        operationId: "createLink", summary: "Make a link", description: "The address goes through the same safety checks as on the website.",
        parameters: [{ name: "Idempotency-Key", in: "header", description: "Any text of up to 100 characters, a new one for each link. Sending the same request again then gives the same link instead of a second one.", schema: { ...text, maxLength: 100 } }],
        requestBody: { required: true, content: json(ref("NewLink"), { destination: "https://shop.example/spring", name: "spring-sale", tags: ["spring"] }) },
        responses: withErrors({ 201: good("The new link.", ref("Link"), link) }, [400, 403, 409, 413, 422]),
      },
    },
    "/links/{id}": {
      parameters: [id],
      get: { operationId: "getLink", summary: "Get a link", responses: withErrors({ 200: good("The link.", ref("Link"), link) }, [404]) },
      patch: {
        operationId: "updateLink", summary: "Change a link, or turn it on or off", description: "What you leave out stays as it is. `null` removes an end date, limit, password or campaign. The name of a link never changes.",
        requestBody: { required: true, content: json(ref("LinkChange"), { active: false }) },
        responses: withErrors({ 200: good("The link as it is now.", ref("Link"), { ...link, state: "off" }) }, [400, 403, 404, 413, 422]),
      },
      delete: { operationId: "deleteLink", summary: "Delete a link", description: "It stops at once, and its name stays taken.", responses: withErrors({ 204: { description: "Deleted." } }, [403, 404]) },
    },
    "/links/{id}/stats": {
      parameters: [id],
      get: { operationId: "getLinkStats", summary: "Get the numbers of a link", parameters: [days], responses: withErrors({ 200: good("Its numbers.", ref("LinkStats")) }, [404, 422]) },
    },
    "/campaigns": {
      get: { operationId: "listCampaigns", summary: "List campaigns", responses: withErrors({ 200: good("Every campaign.", object({ data: list(ref("Campaign")) })) }, []) },
    },
    "/campaigns/{id}/stats": {
      parameters: [id],
      get: { operationId: "getCampaignStats", summary: "Get the numbers of a campaign", parameters: [days], responses: withErrors({ 200: good("All links of the campaign together.", ref("CampaignStats")) }, [404, 422]) },
    },
    "/me": {
      get: {
        operationId: "getMe", summary: "See what this key can reach",
        responses: withErrors({ 200: good("The key and whose links it reaches.", object({
          owner: object({ type: { ...text, enum: ["person", "team"] }, id: text, name: text }, ["type"]),
          key: object({ name: text, can_write: { type: "boolean" }, expires_at: maybe("string", "date-time") }),
        })) }, []),
      },
    },
  },
  components: {
    securitySchemes: { key: { type: "http", scheme: "bearer", description: "An API key from your dashboard. It starts with ttapi_." } },
    schemas: {
      Link: object({
        id: { type: "string", format: "uuid" }, name: { ...text, description: "The part after the slash." }, short_url: { type: "string", format: "uri" }, destination: { type: "string", format: "uri" },
        state: { ...text, enum: ["on", "off", "expired", "full", "blocked"], description: "`full` has reached its click limit. TapTrail disabled a `blocked` link." },
        clicks: { ...whole, description: "All clicks of people so far." }, tags: list(text), expires_at: maybe("string", "date-time"), click_limit: maybe("integer"), has_password: { type: "boolean" },
        campaign_id: maybe("string", "uuid"), created_at: { type: "string", format: "date-time" },
      }),
      NewLink: { ...object({ destination: { ...text, description: "An address that begins with https:// or http://." }, name: { ...text, description: "Leave it out for a random one. Nobody can change it later." }, ...settings }, ["destination"]), additionalProperties: false },
      LinkChange: { ...object({ destination: text, active: { type: "boolean", description: "`false` turns the link off." }, ...settings }, []), additionalProperties: false, minProperties: 1 },
      Share: object({ label: text, clicks: whole }),
      LinkStats: statsOf("link_id"),
      CampaignStats: statsOf("campaign_id"),
      Campaign: object({ id: { type: "string", format: "uuid" }, name: text, note: maybe("string"), links: whole, created_at: { type: "string", format: "date-time" } }),
      Error: object({ error: object({ code: { ...text, description: "Stays the same, so programs can rely on it." }, message: { ...text, description: "For people. It may change." }, field: { ...text, description: "The value it is about." } }, ["code", "message"]) }),
    },
  },
});
