# Security and overload

What protects TapTrail, what an admin sees, and what to do in an attack.

## The layers

| Layer | What it does |
| --- | --- |
| Vercel | Stops large network attacks on all plans, before they reach TapTrail |
| Flood brake ([flood.ts](../lib/security/flood.ts)) | Counts requests of each network in memory and needs neither Redis nor the database. Short links and bio pages: 600 at once, then 10 a second. Pages and AI apps: 3,000 at once, then 50 a second |
| Limits ([rate-limit.ts](../lib/security/rate-limit.ts)) | Links, passwords, code guessing, keys, sign-ins, reports and more, shared by all servers through Redis |
| Checks | Dangerous and imitated addresses, a browser check, owner checks on everything, limits on the size of requests |
| Browser rules ([policy.ts](../lib/security/policy.ts)) | Pages load scripts only from TapTrail and Cloudflare's check. Pages of short links run one known script and nothing else |

Good to know:

- Bio pages show text from people to everyone. All of it goes through `escapeHtml()` in [view.ts](../lib/bio/view.ts), and the browser rules let nothing but one known script run.
- The brake counts on each server for itself. With several servers running, a network can send more than the numbers above.
- IPv6 addresses of one home count as one network. Visitors in the statistics are still counted by the whole address.
- After 1,000 wrong passwords on one link within ten minutes, from everyone together, the link is shut for up to ten minutes. Someone could do this on purpose to lock a link. The other choice would be endless guessing.
- Scripts inside a page stay allowed, because pages built ahead of time need them. So text from people must never be put into a page as HTML.
- A new page of our own needs its first word in the reserved names in [code.ts](../lib/links/code.ts). A test checks this.

## Visits to other websites

The broken link check is the only part where our server opens addresses that people typed in. Someone could try to reach machines inside a data centre that way, so [visit.ts](../lib/checks/visit.ts) follows these rules:

- Only http and https, only the ports 80, 443, 8080 and 8443, no user names in the address, and never TapTrail itself.
- The name is looked up once. If one of its IP addresses is private, local or reserved, nothing is opened. The connection then goes to exactly the address that was checked, so DNS cannot answer differently a moment later.
- Every redirect goes through the same checks again, five at most.
- 6 seconds for one request, 12 for one link, 16 KB of headers. The page itself is never read.
- No cookies, no keys and nothing about people is sent. What the site sends back is not kept, only the kind of result and the status code.
- "Check now": 20 in ten minutes for each account, 30 in ten minutes for each website from everyone together.

## What admins see

**Admin, Security** shows refused requests as totals for each hour. No addresses and no visitor codes are saved, only the account when a limit belongs to one. The totals can miss a few seconds when a server stops.

Sentry gets one message when a kind passes its mark within one hour. The marks are in [events.ts](../lib/security/events.ts).

## In an attack

1. **Look at Admin, Security.** Which kind grows, and is the site slow?
2. **Site slow or down:** in Vercel, open the project, then Firewall, and turn on Attack Mode. It is free. Every visitor then passes a short check. AI apps, scripts and some link previews cannot pass it, so turn it off afterwards.
3. **One address causes it:** Vercel's Firewall shows it. Block it there. The free plan has a few such rules.
4. **Many false accounts, bad links or strange apps:** pause new accounts, new links, changes to bio pages, new AI apps, teams, the public API or CSV uploads in Admin, Security. Short links and people who are signed in go on.
5. **An account was taken over:** open it under Admin, Users. Sign it out everywhere, and turn off its keys and apps. Block it only to stop its links too.
6. **A team or an API key breaks the rules:** block the team under Admin, Teams, or revoke the key under Admin, API.
7. **A secret got out:** make a new one in the service it belongs to, change it in Vercel and deploy. For `BETTER_AUTH_SECRET`, read [the note](sign-in.md#the-secret) first.
7. Open the switches again. Each change is in the admin log.
