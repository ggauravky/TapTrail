# Signing in from an AI assistant

Assistants reach TapTrail at `/api/mcp` in two ways:

- **API key.** The app sends a key that starts with `tt_`. The code is in `lib/keys`.
- **Sign-in (OAuth).** The app sends people to TapTrail. They sign in with Google or a passkey, read what the app may do and where it
  will send them back, and allow it. The app then sends a token.

TapTrail is its own sign-in server, with the MCP plugin of Better Auth. The settings are in `lib/identity.ts`.

## How a sign-in works

1. The app calls `/api/mcp` without a token and gets a 401 that names the discovery page,
   `/.well-known/oauth-protected-resource/api/mcp`.
2. That page names `<site address>/api/auth` as the sign-in server. Its own page,
   `/.well-known/oauth-authorization-server/api/auth`, lists what it can do.
3. The app introduces itself, either with a public address that describes it or by open registration at
   `/api/auth/oauth2/register`.
4. The person signs in, and `/sign-in/allow` asks "Connect … to TapTrail?". It shows the app's name, the permissions, the
   account, and where the app sends them. Anyone can register under any name, so that last line is what to check.
5. The app exchanges its code, with PKCE, for a token that lasts 1 hour and a refresh token that lasts 30 days from its last use.
6. For every request TapTrail checks the token: signature, issuer, audience, kind, expiry and permissions. It also looks up
   the connection, so "Disconnect" works at once and not only when the token expires.

| Permission    | Lets an app                                           |
| ------------- | ----------------------------------------------------- |
| `links:read`  | find and list links, read click numbers, get QR codes |
| `links:write` | make links, and turn links off and on                 |

`offline_access` is added to every request, so the app stays connected. No app can get more than these three.

The audience must be exactly `<site address>/api/mcp`. A token without an audience is refused. Do not loosen this: it is
what stops a token made for another service from working here.

## Connected apps

The Assistants page lists every app that signed in.

- **Disconnect** stops it on the next request, revokes its refresh tokens and takes back what was allowed. The record stays.
- To use it again, people connect it from the app, and TapTrail asks them again.
- **Connections from before Better Auth** (December 2026) are listed with a note to connect once more. They do not work any longer and take no
  place in the limit. An app that still has its old ID leads to a page that explains what to do.

## Limits

- Registration: 60 in 10 minutes from one network, and 16 KB for each request.
- To stop new apps in a hurry, turn off open registration in `lib/identity.ts` and deploy. Connected apps and API keys keep working.

## The first answer must be quick

On 29 December 2026 the Gemini app connected only on the second try. The first time, its first answer took 2.4 seconds. The
wait is the likely reason, not a proven one. So a request without a token, which apps send before they sign in, already gets
the database and the keys ready: `lib/mcp/warm.ts`.

Gemini shows the app as "[Custom] Usetaptrail". Google adds "[Custom]" and takes the name from the address.

## What was tested

On 31 December 2026, on a local production build with a test account and a stand-in for Google:

- The official MCP client (`@modelcontextprotocol` 2.6.0) found everything by itself, registered, signed in, listed the 7 tools,
  used one, renewed its token, was disconnected, and asked for a new sign-in.
- The published description of Claude Code (`https://claude.ai/oauth/claude-code-client-metadata`) is accepted. With another
  return address it is refused.
- Refused: no PKCE, foreign permissions, unknown return addresses, tokens with another issuer, audience or signature, and
  tokens of disconnected apps, blocked people and deleted accounts.

**No AI app has been tested with this sign-in yet.** Claude Code, Codex, Antigravity and the Gemini app worked in December
2026 with API keys or with the sign-in before this one, which says nothing about this one. The site calls an app "Tested" only if
it is in `TESTED_APPS` in `lib/keys/connect.ts`. Add it there after this test, and
write the date into the table. For Claude Code:

1. Connect it, and choose **Allow** in the browser:

   ```powershell
   claude mcp add --transport http --scope user taptrail-signin https://usetaptrail.vercel.app/api/mcp
   ```

   ```powershell
   claude mcp login taptrail-signin
   ```

2. Ask it to list your links and to make one. Open the new link.
3. Disconnect it under **Assistants**. Its next request has to be refused.
4. Remove it with `claude mcp remove --scope user taptrail-signin`.


| App | Signed in | Made and checked a link | Date |
| --- | --- | --- | --- |
| Claude Code | | | |
| Codex | | | |
| Antigravity | | | |
| Gemini app | | | |

## Moving to another address

The issuer and the audience come from `NEXT_PUBLIC_APP_URL`. After a move, everyone who signed in from an app connects it
again. API keys keep working, also at the old address, because `/api/` is not redirected there. See
[custom-domain.md](custom-domain.md).
