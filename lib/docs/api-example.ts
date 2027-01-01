/** The request that makes a link, and its answer. The guide and the landing page show the same one. */
export type ExampleLink = { destination: string; name?: string; tag?: string; /** Keeps the same order from being made twice. */ order: string };

export const KEY = "$TAPTRAIL_API_KEY";

export const curlExample = (base: string, { destination, name, tag, order }: ExampleLink) => `curl ${base}/links \\
  -H "Authorization: Bearer ${KEY}" \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: ${order}" \\
  -d '{"destination": "${destination}", "name": "${name}", "tags": ["${tag}"]}'`;

export const javascriptExample = (base: string, { destination, name }: Pick<ExampleLink, "destination" | "name">) => `const reply = await fetch("${base}/links", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.TAPTRAIL_API_KEY}\`,
    "Content-Type": "application/json",
    "Idempotency-Key": crypto.randomUUID(),
  },
  body: JSON.stringify({ destination: "${destination}"${name ? `, name: "${name}"` : ""} }),
});
const link = await reply.json();
if (!reply.ok) throw new Error(link.error.message);
console.log(link.short_url);`;

export const answerExample = (site: URL, { destination, name, tag }: ExampleLink) => `{
  "id": "0197a3c2-5d1e-7c44-9a02-3f5b8c6d7e10",
  "name": "${name}",
  "short_url": "${new URL(`/${name}`, site).href}",
  "destination": "${destination}",
  "state": "on",
  "clicks": 0,
  "tags": ["${tag}"],
  "expires_at": null,
  "click_limit": null,
  "has_password": false,
  "campaign_id": null,
  "created_at": "2027-03-01T09:00:00.000Z"
}`;
