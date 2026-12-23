<img src="app/icon.svg" width="56" alt="">

# TapTrail

Short links with honest click counts. Shorten an address, share it or print its QR code, and see where the clicks come from.

**Live:** https://usetaptrail.vercel.app

![Landing page with a demo of a link being shortened](docs/screenshots/landing.jpg)

## Features

- **Short links and aliases.** A random 7-character code, or a name you choose.
- **Changeable after sharing.** Point a link somewhere new or turn it off. The short address stays the same.
- **QR codes** for every link, as PNG or SVG. Scans are counted apart from other clicks.
- **Expiry dates and click limits.** A link can stop at a set time or after a set number of clicks. The limit holds even when many people arrive at once.
- **Passwords.** Visitors enter one before the link opens. Only a salted scrypt hash is stored, and wrong tries are limited.
- **Campaign tags and tagged copies.** Build UTM addresses, and share a separate copy on WhatsApp, on Instagram or in a resume to see which one brings clicks.
- **Tags and search** to find links by name, address or tag.
- **CSV export** of one link or all of them, for any period, without IP addresses or visitor hashes.
- **Click stats.** Clicks and unique visitors by day, with country, device and referring site.
- **Bots left out.** Known bots, chat previews, `HEAD` requests and preloads don't count.
- **Private by design.** IP addresses are never stored, and opening a short link sets no cookies.
- **Safe destinations.** Links cannot lead to TapTrail itself, private networks or fake copies of well-known sites. Doubtful ones need a confirmation and go to the report queue.
- **Link reports.** Anyone can report a harmful link at `/report`, without an account.
- **Admin panel.** Totals, health, a report queue, and tools to disable links, block users and block domains. See [Admin panel](#admin-panel).
- **Light and dark themes** that follow the device until you choose one.

| Dashboard | Link page, dark | Phone |
| --- | --- | --- |
| ![Dashboard with overview numbers and a click chart](docs/screenshots/dashboard.jpg) | ![Statistics for one link in the dark theme](docs/screenshots/link-dark.jpg) | ![Landing page on a phone](docs/screenshots/phone.jpg) |

All screenshots use sample data.

## Stack

| Part | Used for |
| --- | --- |
| Next.js 16, React 19, TypeScript | Pages, server actions and redirects |
| Tailwind CSS 4, Base UI | Interface ([design system](docs/design-system.md)) |
| Neon Postgres, Prisma 7 | Links and click counts |
| Upstash Redis | Link cache and rate limits |
| Clerk | Accounts |
| Cloudflare Turnstile | Spam check when a link is made. If it is blocked, people can still create up to 30 links a day |
| Sentry | Errors, traces and logs, without personal data |
| Vercel | Hosting |

## Set it up

You need Node.js 24 or newer and free accounts with Clerk, Neon, Upstash and Cloudflare.

1. Install the packages.

   ```sh
   git clone https://github.com/ggauravky/TapTrail.git
   cd TapTrail
   npm install
   ```

2. Copy `.env.example` to `.env.local` and fill it in.

   | Name | Where to find it |
   | --- | --- |
   | `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` on your computer |
   | `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Neon: the pooled and direct connection strings |
   | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Upstash: your Redis database, REST API |
   | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Clerk: API keys, or `npx clerk env pull` |
   | `CLERK_WEBHOOK_SIGNING_SECRET` | Optional. Stops the links of deleted accounts, see [Deleted accounts](#deleted-accounts) |
   | `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile. Its [test keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) work locally |
   | `VISITOR_HASH_SECRET` | Any random text of 32 characters or more |
   | `NEXT_PUBLIC_SENTRY_DSN` | Optional. Sentry: project settings, Client Keys. Without it nothing is sent |
   | `SENTRY_AUTH_TOKEN` | Optional, only in Vercel. Uploads source maps, so errors point to the real code |
   | `ADMIN_EMAILS` | Addresses of the admins, separated by commas. Empty means nobody is an admin |

3. Create the tables and start the app.

   ```sh
   npm run db:migrate
   npm run dev
   ```

## Check it

| Command | What it checks |
| --- | --- |
| `npm run typecheck` | Types |
| `npm run lint` | Code style and React rules |
| `npm test` | Link rules, unsafe and look-alike addresses, expiry across time zones, passwords, UTM and CSV output, bot detection, visitor hashing, chart math, who counts as an admin |
| `npm run test:db` | Redirects with and without Redis, limits, expiry, double submits, deleted accounts, passwords, export, ownership, admin access and blocking, against the database in `.env.local` |
| `npm run build` | Production build |

## Deploy it

Vercel deploys `main` to production and gives every other branch a preview. Production builds run `prisma migrate deploy` first. Previews never do, and should have their own database branch.

## Deleted accounts

When someone deletes their account, Clerk tells TapTrail and all their links stop working. The names stay taken, so nobody else can reuse a printed link. To turn this on:

1. In the Clerk dashboard, open Webhooks and add the endpoint `https://<your address>/api/webhooks/clerk` with the event `user.deleted`.
2. Copy its signing secret to `CLERK_WEBHOOK_SIGNING_SECRET` in Vercel, for Production, and deploy again.

TapTrail checks the signature of every message. If something fails, Clerk sends the message again later. Accounts deleted before the endpoint existed are not covered.

## Admin panel

Put your address in `ADMIN_EMAILS`, in `.env.local` and in Vercel, and deploy again. Never commit it. Sign in with that address at `/sign-in` and you land on `/admin`. Everyone else, signed in or not, gets a 404 there.

- An address only counts once Clerk has verified it. Every admin page and action asks Clerk again on the server, so removing someone from the list works from the next deployment on.
- Addresses with `+clerk_test` never count in production. On a Clerk development instance anyone can verify those.
- Disabling a link or blocking a user takes effect at once, also for links kept in Redis. Blocking a user keeps each link's own state, so unblocking brings back only the links that were on.
- A blocked domain covers its subdomains. It stops new links and edits. Links that already lead there keep working until you disable them.
- Every change is written to the log in the same transaction: who, what, target and time.
- The panel never shows IP addresses, visitor hashes or link passwords. The [privacy page](https://usetaptrail.vercel.app/privacy) tells users what admins can see.
- Usage is shown for Postgres, Redis and Clerk, which report it to the app. For Vercel and for computing time, use the dashboards of those services.

[Add Cloudflare Access later](docs/cloudflare-access.md) explains how to put a second login in front of the panel once there is an own domain.

## How it works

- `app/[code]/route.ts` answers short links: Redis first, then Postgres, then a `302`. The click is saved after the response, so visitors don't wait for it.
- Links with a password or a click limit are never answered from Redis. Postgres checks the rules and counts the click in one `UPDATE`, and only then is the address sent.
- On a link with a click limit, bots and previews see a TapTrail page instead of the address. They use up no clicks, and nobody can pass the limit by pretending to be a bot.
- `?via=` names the copy of a link that was opened: `/menu?via=whatsapp`. QR codes use `?via=qr`. Codes made before that still work and count as the plain link.
- `lib/links/actions.ts` creates and changes links. Every query includes the owner, so nobody can reach another person's link.
- `lib/clicks/record.ts` saves a click and its counters in one SQL statement.
- `app/api/export/route.ts` streams CSV files. Cells that a spreadsheet would run as a formula are turned into plain text.
- `lib/sentry/options.ts` sets up error reporting for server and browser. It turns off everything Sentry collects about people, and `lib/sentry/scrub.ts` takes email addresses, IP addresses and query strings out of the rest. In production, one request in ten is traced.
- Unique visitors are counted with a keyed hash of link, day, IP address and browser. It changes every day, and the IP address itself is never stored.
