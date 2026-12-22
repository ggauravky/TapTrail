# TapTrail

Short links with click analytics. Next.js, Prisma, Neon, Upstash Redis, Clerk and Turnstile, on Vercel in Singapore.

## Run it

1. `npm install`
2. Create `.env.local` with the names in `.env.example`. `npx clerk env pull` writes the Clerk keys.
3. `npm run db:migrate`
4. `npm run dev`

## Check it

- `npm test`: link rules, bot detection, visitor hashing
- `npm run test:db`: click counting and ownership, on the Neon dev branch
- `npm run typecheck`, `npm run lint`, `npm run build`

## How it works

- `app/[code]/route.ts` answers short links: Redis, then Postgres, then a 302. The click is saved after the response.
- `lib/links/actions.ts` creates and changes links. Every query includes the owner.
- Visitors are counted with a keyed hash of link, day, IP and browser. The IP is never stored, and the hash changes daily.
- Prisma stays on version 7 until 8 is final, and TypeScript on 6 until typescript-eslint supports 7.
