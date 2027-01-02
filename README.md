<img src="app/icon.svg" width="56" alt="">

# TapTrail

TapTrail is a free URL shortener with QR codes and click analytics. Shorten an address, share it or print its QR code, and see where the clicks come from. You can change where a link leads after it is printed, and bots are left out of the counts.

**Try it:** https://usetaptrail.vercel.app

![The TapTrail landing page](docs/screenshots/landing.jpg)

## Features

- **Short links and aliases.** A random 7-character code, or a name you choose.
- **Changeable after sharing.** Point a link somewhere new or turn it off. The short address stays the same.
- **QR codes** for every link, with your own colours, shapes and logo, as PNG, SVG or a PDF in real print size. Every code is read back before you can download it. Styles and a brand kit can be saved. Scans are counted apart from other clicks.
- **Image links.** Upload a picture and share it with a short link, with the same passwords, end dates and statistics. See [Image links](#image-links).
- **Bio page** at `/@name`, built from cards on a snapping grid, with templates, a live preview and a draft that visitors see only after “Publish”. See [Bio pages](#bio-pages).
- **Campaigns** group links, add up their clicks and compare them.
- **Teams** with owners, editors and viewers, and invites that only the invited Google account can accept. See [Teams](#teams).
- **Public API** at `/api/v1`, with read and write keys, idempotency keys and an OpenAPI file. See [Public API](#public-api).
- **CSV upload** of up to 500 links, with a preview of every problem and a result file.
- **Expiry dates and click limits.** A link can stop at a set time or after a set number of clicks. The limit holds even when many people arrive at once.
- **Passwords.** Visitors enter one before the link opens. Only a salted scrypt hash is stored, and wrong tries are limited.
- **Campaign tags and tagged copies.** Build UTM addresses, and share a separate copy on WhatsApp, on Instagram or in a resume to see which one brings clicks.
- **Tags and search** over all your links by name, address or tag, 20 per page. The address of the page keeps the search, filters and order. Turn off or delete every match at once: deleting more than one page asks you to type the number.
- **Broken link check** marks links whose page failed on three different days. Never changes a link, and can be turned off for each one.
- **CSV export** of one link or all of them, for any period: every click, or totals per day. Without IP addresses or visitor hashes.
- **Click stats.** Clicks and unique visitors by day, with country, region, device, browser, operating system and referring site. See [What the numbers mean](#what-the-numbers-mean).
- **Bots left out.** Known bots, chat previews, `HEAD` requests and preloads don't count.
- **Private by design.** IP addresses are never stored, and opening a short link sets no cookies. The one exception is a picture behind a password or click limit: a signed cookie opens it for 5 minutes.
- **Safe destinations.** Links cannot lead to TapTrail itself, private networks or fake copies of well-known sites. Doubtful ones need a confirmation and go to the report queue.
- **Link reports.** Anyone can report a harmful link at `/report`, without an account.
- **Admin panel.** Totals, health, a report queue, and tools to disable, delete and restore links, block users and block domains. See [Admin panel](#admin-panel).
- **Light and dark themes** that follow the device until you choose one.

| Dashboard | Link page, dark | Phone |
| --- | --- | --- |
| ![Dashboard with overview numbers and a click chart](docs/screenshots/dashboard.jpg) | ![Statistics for one link in the dark theme](docs/screenshots/link-dark.jpg) | ![Landing page on a phone](docs/screenshots/phone.jpg) |

All screenshots use sample data.

## Guides

- [All docs](https://usetaptrail.vercel.app/docs)
- [Make short links with your AI assistant: MCP setup](https://usetaptrail.vercel.app/docs/mcp), with a guide for each app
- [Example prompts for short links](https://usetaptrail.vercel.app/docs/prompts)
- [Make a bio page for your links](https://usetaptrail.vercel.app/docs/bio-page)
- [Group links into campaigns](https://usetaptrail.vercel.app/docs/campaigns)
- [Make many short links from a CSV file](https://usetaptrail.vercel.app/docs/csv-upload)
- [Share links with a team](https://usetaptrail.vercel.app/docs/teams)
- [Use the API](https://usetaptrail.vercel.app/docs/api)
- [How to track QR code scans on posters](https://usetaptrail.vercel.app/docs/track-qr-code-scans)
- [How to change a QR code link after printing](https://usetaptrail.vercel.app/docs/change-qr-code-link)
- [Password-protected and expiring links](https://usetaptrail.vercel.app/docs/password-and-expiring-links)
- [Why click counts differ, and how ours work](https://usetaptrail.vercel.app/docs/how-clicks-are-counted)
- [TapTrail as a free Bitly alternative](https://usetaptrail.vercel.app/docs/bitly-alternative)

## Stack

| Part | Used for |
| --- | --- |
| Next.js 16, React 19, TypeScript | Pages, server actions and redirects |
| Tailwind CSS 4, Base UI | Interface ([design system](docs/design-system.md)) |
| Neon Postgres, Prisma 7 | Links and click counts |
| Upstash Redis | Link cache and rate limits |
| Better Auth | Accounts, sign-in with Google or a passkey, and [sign-in for AI apps](docs/assistant-sign-in.md) |
| Cloudinary | Pictures of image links and photos of bio pages |
| Cloudflare Turnstile | Spam check when a link is made. If it is blocked, people can still create up to 30 links a day |
| Sentry | Errors, traces and logs, without personal data |
| Vercel | Hosting |

## Set it up

You need Node.js 24 or newer and free accounts with Google Cloud, Neon, Upstash and Cloudflare.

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
   | `BETTER_AUTH_SECRET` | Any random text of 32 characters or more. Read [the note](docs/sign-in.md#the-secret) before you change it |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google Cloud: a web client, see [Set up Google](docs/sign-in.md#set-up-google) |
   | `CONTACT_EMAIL` | Optional. Shown to signed-in people who miss their links. Without it they see the GitHub page |
   | `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile. Its [test keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) work locally |
   | `SAFE_BROWSING_API_KEY` | Optional. Google Cloud: a key for the Safe Browsing API, see [Unsafe addresses](#unsafe-addresses) |
   | `VISITOR_HASH_SECRET` | Any random text of 32 characters or more |
   | `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` | Optional. The codes from Google Search Console and Bing Webmaster Tools that prove the site is yours. Set them in Vercel, then deploy again |
   | `CRON_SECRET` | Only in Vercel. Any random text of 32 characters or more, see [Daily check](#daily-check) |
   | `NEXT_PUBLIC_SENTRY_DSN` | Optional. Sentry: project settings, Client Keys. Without it nothing is sent, and `npm run dev` never sends anything |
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
| `npm test` | Link rules, unsafe and look-alike addresses, expiry across time zones, passwords, UTM and CSV output, bot detection, visitor hashing, chart math, who counts as an admin. Every QR style is drawn as PNG, SVG and PDF and read back. Private pages and short links stay out of search engines |
| `npm run test:db` | Redirects with and without Redis, limits, expiry, double submits, deleted links and accounts, passwords, export, ownership, admin access and blocking, against the database in `.env.local`. Also lost connections while a click is saved, midnight and month ends, and equal totals everywhere |
| `npm run test:load` | 500 visitors at once on one link, on 100 links, and on a link with a limit of 100. Needs `npm run build` and `npm start` first, and a test database in `.env.local`. It makes its own account and links and removes them |
| `npm run build` | Production build |

## Deploy it

Vercel deploys `main` to production and gives every other branch a preview. Production builds run `prisma migrate deploy` first. Previews never do, and should have their own database branch.

Google sign-in needs its own settings: [docs/sign-in.md](docs/sign-in.md).

What protects the site, and what to do in an attack: [docs/security.md](docs/security.md).

To move to a domain of your own, follow [docs/custom-domain.md](docs/custom-domain.md).

To add or update a public page, or to set up Google and Bing, follow [docs/seo.md](docs/seo.md).

## QR codes

Every link has its own editor at `/dashboard/links/[id]/qr`, and templates below it at `/qr/designs`. The old `/dashboard/qr` leads to the list of links. Everything is drawn in the browser. `lib/qr/draw.ts` turns an address and a design into shapes, and the preview, PNG, SVG and PDF all draw those same shapes.

- Codes that phones could miss are refused: the contrast has to be 4.5 or more, the code has to be darker than its background, and the four empty modules around it always stay. The server checks saved styles with the same rules.
- With a logo the code uses error correction level H. The logo covers at most 24% of the width.
- A worker reads the finished picture back with jsQR, once in full size and once small. Downloads stay locked until both match the address.
- The smallest print width assumes 0.5 mm per module, and never less than 2 cm. Test a printed copy before you order many.
- The PDF has exactly the width you choose. Its colours are RGB, so a print shop converts them to CMYK.
- Logos are stored in the database as PNG, up to 512 pixels and 80 KB, 20 per user.
- `lib/posters/scene.ts` places the texts, logo and code of a template on its page. The preview, PNG and PDF all draw that same scene. Text shrinks, then wraps, then ends with “…”. In a PDF it is a 600 dpi picture, so every script prints without a font in the file.
- A saved design gets its own tag, such as `?via=qr-night-market`. The link page compares designs by it. Link, template and tag never change afterwards, and a deleted design keeps its tag, because printed copies may still be scanned.
- Choose links in the list to download their codes as one ZIP, made in the browser by `lib/zip.ts`.

## Image links

Under **New link**, choose **Image** to share a picture instead of an address. The short link opens a page on TapTrail that shows it.

Set it up with a free [Cloudinary](https://cloudinary.com) account: open **Settings, API Keys** and put `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` into `.env.local` and into Vercel. Without all three, the option does not appear.

- JPG, PNG and WebP, up to 2,000 pixels on each side. Larger pictures are made smaller in the browser.
- The browser draws the picture again before the upload, so its place and camera details never leave the device. The server reads the real type and size from the bytes, not from the name, and Cloudinary keeps only a new WebP copy.
- Uploads are signed on the server. The files are private at Cloudinary: TapTrail checks the link on every view and passes the picture on, so a link that is off, expired or deleted shows no picture.
- A password and a click limit are checked by the short link. Someone who got through can pass on the address of the page behind it, as with any other link.
- Up to 100 images for each account and 30 a day. Deleted ones count, because their files are kept.
- Admins can look at a picture and erase it for good if it is illegal or harmful. That is written to the log. The overview shows how much of the free plan is used and warns from 80%.

## Bio pages

Each account has one page at `/@name`, made under **Bio page** in the dashboard. Photos need the Cloudinary settings from [Image links](#image-links). Everything else works without them.

- In the `app` folder, "@" means something else to Next.js, so [next.config.ts](next.config.ts) sends `/@name` to `app/p/[name]`. The page is plain HTML with one known script, like the other pages for visitors.
- The page only lists short links. They keep their password, end date and limit, and count the click themselves, so nothing is counted twice. A new address becomes a short link first, with all its checks.
- [names.ts](lib/bio/names.ts) decides which names are allowed. Every name is stored with a "shape", in which `g0kul`, `go-kul` and `gokul` are the same. That shape is unique, so lookalikes are refused. A page keeps all its earlier names, and they lead to the new one.
- A visit reads one entry from Redis, or makes one query when there is none. The entry is cleared when the page, one of its links or the account changes. Short links do not know about bio pages, so a redirect costs the same as before.
- Two tabs cannot overwrite each other: the older one is told to reload.
- Settings that came later, such as the cover, galleries, a picture behind the page, dates on cards and the highlight, have defaults in [design-schema.ts](lib/bio/design-schema.ts), so a page from before looks the same and the database did not change. Pictures are sent in three widths, which Cloudinary makes once each.
- Nothing is erased. Removed links, earlier names and earlier photos stay in the database. Up to 100 pictures for each page.
- Admins find the pages under **Pages**. They can disable one, and erase a photo if it is illegal or harmful. Changes to all pages can be paused under **Security**.

## Teams

- A team has a row in `User` with the same ID, so links, campaigns and styles belong to it as they belong to a person. [space.ts](lib/teams/space.ts) is the one place that says whose data a request works with and what the person may do there.
- The cookie `space` holds only which team someone chose. Every request asks the database again, and every write asks once more inside its transaction with `hold()`.
- Every change of members begins with `lockTeam()` in [change.ts](lib/teams/change.ts). It waits for writes that have begun, so two owners cannot both be the last to leave.
- Invite links work once, for 7 days. Only their SHA-256 hash is stored. TapTrail sends no email.
- Bio pages, passkeys and AI assistants stay personal.

## Public API

- [gate.ts](lib/api/gate.ts) does the same steps for every request: pause switch, key, limits, permission, idempotency key, then the work. Links are made and changed by the same code as on the website.
- Keys begin with `ttapi_`. Keys of AI assistants do not work here, and these do not work for assistants.
- [openapi.ts](lib/api/openapi.ts) is served at `/api/v1/openapi.json`. A test compares it with the routes.
- There are no CORS headers, so a key never belongs in a web page.

## Unsafe addresses

New and changed addresses are checked with [Google Safe Browsing](https://developers.google.com/safe-browsing). Google gets the first 4 bytes of some hashes, never the address. If Google does not answer within 2 seconds, the link is saved and the error goes to Sentry. Links are not checked again later. To turn the check on:

1. In [Google Cloud](https://console.cloud.google.com), create a project and enable the **Safe Browsing API**. It is free and needs no billing account.
2. Under **Credentials**, create an API key and restrict it to the Safe Browsing API.
3. Save it in Vercel as `SAFE_BROWSING_API_KEY`, for Production, and deploy again.

Google allows this only for [non-commercial use](https://developers.google.com/safe-browsing/terms), "not for sale or revenue generating purposes". Before TapTrail earns money, remove the key or move to Google's paid Web Risk.

## Deleted links

Deleting hides a link from its owner and closes it for good. Nothing is erased: the link, its clicks and its reports stay in the database, and its name is never given out again. Admins still see deleted links and can restore them. Restoring undoes only the deletion, so a blocked link, a blocked user or a deleted account keeps the link closed.

A deleted link is also turned off, with the same time stamp in `disabledAt` and `deletedAt`. If you go back to a version from before this feature, deleted links therefore stay closed, but their owners see them again as "Off".

[PRIVACY_TODO.md](PRIVACY_TODO.md) lists what the privacy page still has to say about this.

## Accounts

People sign up and sign in with Google only. [docs/sign-in.md](docs/sign-in.md) explains the setup and the rules.

When someone deletes their account, all their links stop working first. Then their name, address, sessions and app permissions are erased. The links and their click counts stay in the database, and the names stay taken, so nobody else can reuse a printed link.

## Daily check

Every night at about 01:30 UTC, Vercel calls `/api/cron/daily`. It works on finished days:

1. It compares all counts with each other: rows with daily totals, visitor codes with daily visitors, and daily totals with each link's total. Differences go to Sentry as `ClickCountMismatch`. It never changes a count.
2. It marks clicks that arrive like clockwork as possibly automated.
3. It erases the network codes that step 2 needs before they are 7 days old. Clicks stay.

To turn it on, add `CRON_SECRET` in Vercel for Production and deploy again. Without it, every call gets a `401`, nothing is checked, and no network codes are saved. To run it by hand, open the project's Cron Jobs settings in Vercel and press Run.

### Broken link check

Every night at about 03:30 UTC, Vercel calls `/api/cron/links` with the same secret. It opens the pages behind up to 200 links and saves what it found in the table `LinkCheck`. That covers about 1,400 links a week. A link counts as broken after failed checks on three days. Links are never changed.

- [address.ts](lib/checks/address.ts) and [visit.ts](lib/checks/visit.ts): which addresses our server may open, and how. See also [security.md](docs/security.md#visits-to-other-websites).
- [store.ts](lib/checks/store.ts): whose turn it is, and the rule of three days.
- [run.ts](lib/checks/run.ts): the size of a batch and the time limit. Vercel's free plan allows one run a day for each job, and 300 seconds.

## Admin panel

Put your address in `ADMIN_EMAILS`, in `.env.local` and in Vercel, and deploy again. Never commit it. Sign in with that address at `/sign-in` and you land on `/admin`. Everyone else, signed in or not, gets a 404 there.

- An address only counts if Google has verified it. Every admin page and action reads it from the database again on the server. Removing someone from the list works from the next deployment on.
- Disabling a link or blocking a user takes effect at once, also for links kept in Redis. Blocking a user keeps each link's own state, so unblocking brings back only the links that were on.
- A blocked domain covers its subdomains. It stops new links and edits. Links that already lead there keep working until you disable them.
- Deleting a link asks for a reason, which goes into the log. See [Deleted links](#deleted-links).
- Every change is written to the log in the same transaction: who, what, target and time.
- The panel never shows IP addresses, visitor hashes or link passwords. The [privacy page](https://usetaptrail.vercel.app/privacy) tells users what admins can see.
- Usage is shown for Postgres and Redis, which report it to the app. For Vercel and for computing time, use the dashboards of those services.

[Add Cloudflare Access later](docs/cloudflare-access.md) explains how to put a second login in front of the panel once there is an own domain.

## What the numbers mean

| Word | Meaning | What is approximate |
| --- | --- | --- |
| Click | Someone was sent on to the address. Opening a link twice, or refreshing the short address, is two clicks. With a password or a click limit, it counts when they get through | Your own visits count too. Counting happens on the server, so ad blockers and private windows change nothing. A visit without a connection never arrives |
| Daily unique visitor | Clicks on the same day (UTC) from the same IP address and browser, per link. Someone who returns the next day counts again, so days are averaged and never shown as a number of people | Two people with the same phone on one Wi-Fi are one visitor. One person who changes from Wi-Fi to mobile data is two |
| Bot | Search engines, link previews in chat apps, `HEAD` requests, and pages a browser loads ahead of time. Never part of clicks | A bot that pretends to be a browser counts as a click |
| Country, region | From the IP address, read by Vercel. "Unknown" when it cannot tell, and for clicks from before regions were saved | Mobile networks are often placed in another region. A VPN shows its own country |
| Possibly automated | At least 21 clicks in a row from one network and browser, with almost equal pauses. Marked once a day, still part of clicks | A program with random pauses is missed. A busy campus is not marked for being busy |
| Device, browser, system | From the hints and the name the browser sends. Unusual names are "Other", clicks from before this was saved are "Not recorded" | iPads often say they are a Mac, and apps such as Instagram show up as Safari or Chrome |
| Left out | Clicks over the limit for one network: 500 at once per link, then one more each second. The visitor still gets through. Shown under the chart | |

Days run from midnight to midnight UTC everywhere: totals, chart, lists and CSV. The dashboard shows when that is in your own time.

### Check the numbers yourself

Every click is kept in three places that change together: the link's total, the daily total and one row with details. This finds every link where they differ. No rows means all numbers match.

```sql
SELECT l."code", l."totalClicks", d."clicks" AS "daily", c."clicks" AS "rows"
FROM "Link" l
LEFT JOIN (SELECT "linkId", sum("clicks") AS "clicks" FROM "DailyStat" GROUP BY 1) d ON d."linkId" = l."id"
LEFT JOIN (SELECT "linkId", count(*) AS "clicks" FROM "Click" WHERE "trafficType" = 'HUMAN' GROUP BY 1) c ON c."linkId" = l."id"
WHERE l."totalClicks" <> coalesce(d."clicks", 0) OR l."totalClicks" <> coalesce(c."clicks", 0);
```

## How it works

- `app/[code]/route.ts` answers short links: Redis first, then Postgres, then a `302`. The click is saved after the response, so visitors don't wait for it.
- Links with a password or a click limit are never answered from Redis. Postgres checks the rules and counts the click in one `UPDATE`, and only then is the address sent.
- On a link with a click limit, bots and previews see a TapTrail page instead of the address. They use up no clicks, and nobody can pass the limit by pretending to be a bot.
- `lib/clicks/classify.ts` reads what a request says about itself, without waiting for anything. Browser hints (`Sec-CH-UA`) come first, then the user agent.
- `?via=` names the copy of a link that was opened: `/menu?via=whatsapp`. QR codes use `?via=qr`. Codes made before that still work and count as the plain link.
- `lib/links/actions.ts` creates and changes links. Every query includes the owner, so nobody can reach another person's link.
- `lib/clicks/record.ts` saves a click and its counters in one SQL statement. If that fails it tries again. Each visit has a random ID that can be saved only once, so a second try or a button pressed twice never counts double.
- A browser that loads a link ahead of time gets a `503` instead of the address. It then asks again when the link is really opened, and that visit is counted.
- `app/api/export/route.ts` streams CSV files. Cells that a spreadsheet would run as a formula are turned into plain text.
- `lib/sentry/options.ts` sets up error reporting for server and browser. In the browser it loads a few seconds after the page, or at once when something fails, so it does not hold up the first taps. It turns off everything Sentry collects about people, and `lib/sentry/scrub.ts` takes email addresses, IP addresses and query strings out of the rest. It sends nothing from `npm run dev`. In production, one request in ten is traced.
- Unique visitors are counted with a keyed hash of link, day, IP address and browser. It changes every day, and the IP address itself is never stored.
