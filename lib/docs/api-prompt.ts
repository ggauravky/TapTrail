import { NEW_LINKS_PER_DAY, PAGE_MAX, PER_DAY, PER_MINUTE } from "@/lib/api/limits";
import { problems, type Problem } from "@/lib/api/problems";
import { RANGES } from "@/lib/stats/series";

/** What each problem means. The page for people and the text for agents say the same. */
export const meanings: Record<Problem, string> = {
  bad_request: "The body is not JSON, or the Idempotency-Key cannot be used.",
  unauthorized: "The key is missing, wrong, expired or revoked.",
  forbidden: "The key may only read, or the account or team is blocked.",
  not_found: "It does not exist, or this key cannot reach it.",
  name_taken: "Another link has this name. Choose another one.",
  request_running: "The first request with this Idempotency-Key has not finished. Try again in a moment.",
  too_large: "The request is longer than 16 KB.",
  invalid: "A value does not work. “field” says which one.",
  confirm_on_website: "The address looks like a copy of a well-known site. If you are sure, make this link on the website.",
  key_reused: "This Idempotency-Key was used for a different request. Use a new one.",
  too_many_requests: "A limit is reached. Wait as many seconds as “Retry-After” says.",
  server_error: "Something went wrong at TapTrail. Try again later.",
  unavailable: "The API or new links are paused, or TapTrail cannot save right now.",
};

const at = (path: string, site: string) => new URL(path, site).href;

/**
 * A request that people paste into their coding agent. The agent reads the rest by itself,
 * and a real key must never reach the chat, the code or a page.
 */
export const apiPrompt = (site: string) => `Add TapTrail short links to this project.

What I want: (write it here, for example "shorten the link in every invoice email")

Read this first. It explains the whole API in one page: ${at("/docs/api.md", site)}
Every field, for tools: ${at("/api/v1/openapi.json", site)}

Steps:
1. Look at this project: its language, its style, and how it reads secrets. If what I want is not clear, ask me.
2. Write one small client that runs on the server, in the style of the project. Add no package unless it is needed.
3. Read the key from the environment variable TAPTRAIL_API_KEY. If it is missing, tell me to make one at ${at("/dashboard/api", site)}, and where to put it.
4. Use the client for what I want. Handle errors, and wait as long as Retry-After says.
5. Check the key with GET /me, which changes nothing. Then tell me what you changed and how to try it.

Rules:
- Never ask me for the key in this chat, never print it, and never put it in code, in a web page or in a file that Git keeps.
- Send an Idempotency-Key with every new link, so a repeat never makes a second one.
- Ask me before you make, change or delete real links as a test.
`;

/** The API on one page of Markdown, short enough for an agent to read whole. */
export const apiGuide = (site: string) => `# TapTrail API

Make short links, change them and read their clicks. Free, JSON only.

- Base address: ${at("/api/v1", site)}
- OpenAPI file: ${at("/api/v1/openapi.json", site)}
- Make a key: ${at("/dashboard/api", site)}
- Guide for people: ${at("/docs/api", site)}

## Key

Send \`Authorization: Bearer <key>\` with every request. Keys begin with \`ttapi_\`. A key may read, or read and write. It reaches the links of one person or one team.

Call the API from a server only. It has no CORS headers, so browsers cannot call it. Keep the key in an environment variable such as \`TAPTRAIL_API_KEY\`, never in code, in a web page or in Git.

## Requests

| Request | What it does | Key |
| --- | --- | --- |
| GET /me | What the key may do, and whose links it reaches | read |
| GET /links | List links, the newest first | read |
| POST /links | Make a link (201) | write |
| GET /links/{id} | One link | read |
| PATCH /links/{id} | Change a link, or turn it on or off | write |
| DELETE /links/{id} | Delete a link (204). It stops at once, and its name stays taken | write |
| GET /links/{id}/stats | Clicks of a link | read |
| GET /campaigns | List campaigns | read |
| GET /campaigns/{id}/stats | Clicks of all links in a campaign | read |

\`{id}\` is the \`id\` of a link, not its name. To find a link by name, use \`GET /links?name=spring-sale\`.

## Make a link

\`\`\`
POST /links
Content-Type: application/json
Idempotency-Key: order-1042

{"destination": "https://example.com/spring", "name": "spring-sale", "tags": ["spring"]}
\`\`\`

| Field | Value |
| --- | --- |
| destination | Needed. Begins with https:// or http:// |
| name | The part after the slash. Leave it out for a random one. It can never be changed |
| tags | Up to 10 tags of 30 characters |
| expires_at | Time with a zone, such as 2027-05-01T18:00:00Z |
| click_limit | 1 to 1,000,000 |
| password | 6 to 100 characters |
| campaign_id | The id of a campaign |

The answer is the link:

\`\`\`json
{"id": "0197a3c2-5d1e-7c44-9a02-3f5b8c6d7e10", "name": "spring-sale", "short_url": "${at("/spring-sale", site)}", "destination": "https://example.com/spring", "state": "on", "clicks": 0, "tags": ["spring"], "expires_at": null, "click_limit": null, "has_password": false, "campaign_id": null, "created_at": "2027-03-01T09:00:00.000Z"}
\`\`\`

Share \`short_url\`. \`state\` is on, off, expired, full or blocked.

Always send an \`Idempotency-Key\` of up to 100 characters that belongs to the thing you make the link for, such as an order number. The same request with the same key gives the same link back.

## Change a link

PATCH takes the same fields except \`name\`, and \`active\` (true or false). What you leave out stays as it is. \`null\` removes expires_at, click_limit, password or campaign_id.

## Lists and numbers

- GET /links takes \`limit\` (1 to ${PAGE_MAX}, normally 20), \`cursor\`, \`name\`, \`tag\` and \`campaign_id\`. It answers \`{"data": [...], "next_cursor": "..."}\`. Send \`next_cursor\` as \`cursor\` until it is null.
- The stats take \`days\`: ${RANGES.join(", ")}.

## Limits

${PER_MINUTE} requests a minute for each key, ${PER_DAY} a day for each account or team, and ${NEW_LINKS_PER_DAY} new links a day for each person. \`RateLimit-Remaining\` and \`RateLimit-Reset\` say what is left.

## Errors

\`{"error": {"code": "name_taken", "message": "...", "field": "name"}}\`. Rely on \`code\`. \`message\` is for people and may change.

| Code | Status | Meaning |
| --- | --- | --- |
${Object.entries(problems).map(([code, status]) => `| ${code} | ${status} | ${meanings[code as Problem]} |`).join("\n")}

Try again only after request_running, too_many_requests, server_error and unavailable, and with the same Idempotency-Key.
`;
