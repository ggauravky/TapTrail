import type { Metadata } from "next";
import Link from "next/link";
import { Code } from "@/components/app-guide";
import { DocsPage } from "@/components/docs-page";
import { inlineLink, Section, Table } from "@/components/text-page";
import { NEW_LINKS_PER_DAY, PER_DAY, PER_MINUTE, TOKENS_MAX } from "@/lib/api/limits";
import { problems } from "@/lib/api/problems";
import { siteUrl } from "@/lib/app-url";
import { pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.api);

const base = new URL("/api/v1", siteUrl()).href;
const number = new Intl.NumberFormat("en");
const KEY = "$TAPTRAIL_API_KEY";

const meanings: Record<keyof typeof problems, string> = {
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

export default function ApiGuide() {
  return (
    <DocsPage page={pages.api}>
      <p className="mt-6">
        With the API, your own programs make short links, change them and read their numbers. It is free, answers in JSON and
        runs every address through the same safety checks as the website.
      </p>

      <Section title="Make a key">
        <ol>
          <li>Open <Link href="/dashboard/api" className={inlineLink}>API</Link> in your dashboard.</li>
          <li>Give the key a name, choose “Read” or “Read and write”, and choose how long it works.</li>
          <li>Copy the key. TapTrail shows it only once. You can have {TOKENS_MAX} keys.</li>
        </ol>
        <p>
          A key reaches only the links you saw when you made it: your own, or those of one team. Keep it on a server and out of
          web pages, apps and public code. Browsers of other sites cannot call the API, which is on purpose.
        </p>
        <p>Keys for AI assistants begin with something else and do not work here, and these keys do not work for assistants.</p>
      </Section>

      <Section title="Send your first request">
        <p>Save the key in the variable <code>TAPTRAIL_API_KEY</code>, then ask who the key belongs to:</p>
        <Code label="Terminal" what="Copy command" text={`curl ${base}/me \\\n  -H "Authorization: Bearer ${KEY}"`} />
        <p>Every request needs this <code>Authorization</code> line. A key in the address is not accepted.</p>
      </Section>

      <Section title="Make a link">
        <Code
          label="Terminal"
          what="Copy command"
          text={`curl ${base}/links \\
  -H "Authorization: Bearer ${KEY}" \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: order-1042" \\
  -d '{"destination": "https://example.com/spring", "name": "spring-sale", "tags": ["spring"]}'`}
        />
        <p>The answer has status 201 and the new link:</p>
        <Code
          label="Answer"
          what="Copy answer"
          text={`{
  "id": "0197a3c2-5d1e-7c44-9a02-3f5b8c6d7e10",
  "name": "spring-sale",
  "short_url": "${new URL("/spring-sale", siteUrl()).href}",
  "destination": "https://example.com/spring",
  "state": "on",
  "clicks": 0,
  "tags": ["spring"],
  "expires_at": null,
  "click_limit": null,
  "has_password": false,
  "campaign_id": null,
  "created_at": "2027-03-01T09:00:00.000Z"
}`}
        />
        <p>
          Only <code>destination</code> is needed. Without a <code>name</code>, TapTrail chooses a random one. You can also send{" "}
          <code>expires_at</code>, <code>click_limit</code>, <code>password</code> and <code>campaign_id</code>.
        </p>
      </Section>

      <Section title="Never make a link twice">
        <p>
          A connection can break after TapTrail made the link, but before you got the answer. Send an{" "}
          <code>Idempotency-Key</code> with every new link: any text of up to 100 characters, such as an order number. If you
          send the same request again with the same key, you get the same link back instead of a second one.
        </p>
      </Section>

      <Section title="The same in JavaScript">
        <Code
          label="JavaScript"
          what="Copy code"
          text={`const reply = await fetch("${base}/links", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.TAPTRAIL_API_KEY}\`,
    "Content-Type": "application/json",
    "Idempotency-Key": crypto.randomUUID(),
  },
  body: JSON.stringify({ destination: "https://example.com/spring" }),
});
const link = await reply.json();
if (!reply.ok) throw new Error(link.error.message);
console.log(link.short_url);`}
        />
      </Section>

      <Section title="All addresses">
        <Table
          caption="Addresses of the API"
          head={["Request", "What it does", "Key"]}
          rows={[
            [<code key="1">GET /links</code>, "Lists links, the newest first. Filter with name, tag or campaign_id.", "Read"],
            [<code key="2">POST /links</code>, "Makes a link.", "Write"],
            [<code key="3">GET /links/{"{id}"}</code>, "One link.", "Read"],
            [<code key="4">PATCH /links/{"{id}"}</code>, "Changes a link, or turns it on or off.", "Write"],
            [<code key="5">DELETE /links/{"{id}"}</code>, "Deletes a link. It stops at once, and its name stays taken.", "Write"],
            [<code key="6">GET /links/{"{id}"}/stats</code>, "Clicks, visitors, countries, devices and sources for 7, 30 or 90 days.", "Read"],
            [<code key="7">GET /campaigns</code>, "Lists campaigns.", "Read"],
            [<code key="8">GET /campaigns/{"{id}"}/stats</code>, "The numbers of all links in a campaign.", "Read"],
            [<code key="9">GET /me</code>, "What the key may do, and whose links it reaches.", "Read"],
          ]}
        />
        <p>
          Every field is described in the{" "}
          <a href="/api/v1/openapi.json" className={inlineLink}>OpenAPI file</a>, which tools such as Postman can open. You need no key for it.
        </p>
      </Section>

      <Section title="Change, turn off and delete">
        <p>What you leave out stays as it is. <code>null</code> removes an end date, a limit, a password or the campaign.</p>
        <Code label="Terminal" what="Copy command" text={`curl -X PATCH ${base}/links/LINK_ID \\\n  -H "Authorization: Bearer ${KEY}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"active": false}'`} />
        <p>The name of a link never changes, because printed copies carry it.</p>
      </Section>

      <Section title="Read long lists">
        <p>
          A list has 20 links, or up to 100 with <code>limit</code>. If there are more, the answer has a{" "}
          <code>next_cursor</code>. Send it back as <code>cursor</code> to get the next page, until it is <code>null</code>.
        </p>
        <Code label="Terminal" what="Copy command" text={`curl "${base}/links?limit=100&tag=spring" \\\n  -H "Authorization: Bearer ${KEY}"`} />
      </Section>

      <Section title="Limits">
        <ul>
          <li>{PER_MINUTE} requests a minute for each key</li>
          <li>{number.format(PER_DAY)} requests a day for each account or team</li>
          <li>{NEW_LINKS_PER_DAY} new links a day for each person, counted together with AI assistants</li>
        </ul>
        <p>
          Every answer says how much of the minute is left, in <code>RateLimit-Limit</code>, <code>RateLimit-Remaining</code> and{" "}
          <code>RateLimit-Reset</code>. To make many links at once, a <Link href={pages.csv.path} className={inlineLink}>CSV file</Link> is the better way.
        </p>
      </Section>

      <Section title="Errors">
        <p>An error has a code for your program and a sentence for you:</p>
        <Code label="Answer" what="Copy answer" text={`{"error": {"code": "name_taken", "message": "…", "field": "name"}}`} />
        <Table
          caption="Errors of the API"
          head={["Code", "Status", "What it means"]}
          rows={Object.entries(problems).map(([code, status]) => [<code key={code}>{code}</code>, status, meanings[code as keyof typeof problems]])}
        />
      </Section>

      <Section title="If a key gets out">
        <p>
          Revoke it on the API page. It stops at once, and links it made keep working. Then make a new key. A key of a team also
          stops when the owner who made it leaves the team or is no longer an owner.
        </p>
      </Section>
    </DocsPage>
  );
}
