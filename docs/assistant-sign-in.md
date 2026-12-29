# Signing in from an AI assistant

Assistants reach TapTrail at `/api/mcp` in two ways:

- **API key.** The app sends a key that starts with `tt_`. Nothing about this changed.
- **Sign-in (OAuth).** The app sends people to Clerk. They sign in, read what the app may do and where it will
  send them back, and allow it. The app then sends a token from Clerk.

## How a sign-in works

1. The app calls `/api/mcp` without a token and gets a 401 that names the discovery page,
   `/.well-known/oauth-protected-resource/api/mcp`.
2. That page names Clerk as the sign-in server and lists the two permissions.
3. The app introduces itself to Clerk, either with a public address that describes it or by open registration.
4. Clerk shows its consent page. TapTrail uses Clerk's own page, not a copy, because it always shows the app's name,
   the permissions and where the app redirects.
5. For every request TapTrail checks the token itself: signature, issuer, audience, expiry and permissions. It also
   looks up the connection, so "Disconnect" works at once and not only when the token expires.

| Permission    | Lets an app                                           |
| ------------- | ----------------------------------------------------- |
| `links:read`  | find and list links, read click numbers, get QR codes |
| `links:write` | make links, and turn links off and on                 |

The audience must be exactly `<site address>/api/mcp`. A token without an audience is refused. Do not loosen this: it
is what stops a token made for another service from working here.

## Clerk settings

Read on 29 December 2026, before the first change, from the **development** instance. It is the only instance, and the
live site uses it, so a change here reaches the live site at once.

**Status: changed on 29 December 2026.** "Before" is the value to go back to, "Now" is the value today.

| Setting (Backend API name)                                       | Before  | Now                              |
| ---------------------------------------------------------------- | ------- | -------------------------------- |
| Custom permissions (scopes)                                      | none    | `links:read`, `links:write`      |
| `dynamic_client_allowed_scopes`                                  | `null`  | `["links:read", "links:write"]`  |
| `default_scopes`                                                 | `null`  | `["links:read", "links:write"]`  |
| `oauth_jwt_access_tokens`                                        | `false` | `true`                           |
| `aud_claim_enabled`                                              | `false` | `true`                           |
| Registered MCP servers                                           | none    | the live address and a local one |
| `client_id_metadata_documents_advertised`                        | `false` | `true`                           |
| `dynamic_oauth_client_registration`                              | `false` | `true`                           |
| `pkce_required`                                                  | `true`  | no change                        |
| `refresh_token_rotation_grace_period`                            | `30`    | no change                        |
| `aud_claim_refresh_backfill_enabled`                             | `false` | no change                        |
| `oidc_sign_out_enabled`                                          | `false` | no change                        |
| `revoke_oauth_grants_on_session_end`                             | `false` | no change                        |
| `revoke_oauth_grants_on_password_change`                         | `false` | no change                        |
| `client_id_metadata_documents_only_allow_pre_registered_clients` | `false` | no change                        |
| `client_id_metadata_documents_block_implicitly_allowed_clients`  | `false` | no change                        |
| OAuth applications                                               | none    | apps add themselves              |
| Path of the consent page (`paths.oauth_consent`)                 | `null`  | no change: Clerk's own page      |

The order matters. The permissions come first, then the limit, and open registration last. Then no app can ever register
without the limit.

### Adding the two permissions

Only the Clerk dashboard can do this. Open **OAuth applications**, then **Scopes**, and add:

| Scope         | Description, shown on the consent page                                          |
| ------------- | ------------------------------------------------------------------------------- |
| `links:read`  | See your short links, their click numbers and their QR codes                    |
| `links:write` | Make short links for you, and turn your links off and on. It cannot delete them |

If Clerk offers to advertise a scope, turn that on for both, and require consent for both.

### Undoing it

Turning registration off is enough to stop new apps, and is the first thing to do in a hurry. Run this in the project
folder, signed in to the Clerk CLI and linked to TapTrail:

```powershell
npx clerk@latest api instance/oauth_application_settings -X PATCH -d '{\"dynamic_oauth_client_registration\":false,\"client_id_metadata_documents_advertised\":false}'
```

Everything else goes back with:

```powershell
npx clerk@latest api instance/oauth_application_settings -X PATCH -d '{\"dynamic_client_allowed_scopes\":null,\"default_scopes\":null,\"oauth_jwt_access_tokens\":false,\"aud_claim_enabled\":false}'
```

Then, in the dashboard under **OAuth applications**, delete the apps that registered, the MCP servers under **Settings**,
and the two scopes. Turning registration off does not stop apps that are already connected. To
stop one, disconnect it on the Assistants page, which works at once, or delete it at Clerk. API keys do not use any of this and keep working throughout.

## What was tested

On 29 December 2026, on a local build with a test account and the real Clerk development instance:

- **MCP Inspector 2.21.0** found everything by itself, registered, signed in, listed the 7 tools and ran `list_links`.
- **Registration limit.** An app that asks for `email` or `private_metadata` is refused. One that names no permissions
  gets the two above, plus `offline_access`, which lets it stay connected.
- **Consent page.** It shows the app's name, both permissions, a warning that the name is not verified, and the redirect
  address. Anyone can register under any name, such as "Google", so the redirect address is what to check.
- **Refused by Clerk:** no PKCE, a permission outside the limit, an unknown redirect address.
- **Audience.** An app that sends no `resource` gets a token without an audience, and TapTrail refuses it.
- **Refresh** keeps the audience. **Disconnect** stops a valid token on the next request.

## The first answer must be quick

On 29 December 2026 the Gemini app connected on the second try. On the first, its first request got a good answer after
2.4 seconds, but it did not ask for the list of tools. On the second it waited under half a second. Nothing failed on
our side, so the wait is the likely reason, not a proven one. Since then:

- The app's name is read from Clerk after the first answer, not before it. For a moment it can show as "App without a
  name".
- A request without a token, which apps send before they sign in, gets Clerk's keys and the database ready.

On a local build the first answer went from about 2.3 to 1.2 seconds, and on a server that had just started from 4.5 to
about 4. The test database is far away, so the live site is faster than both.

Gemini shows the app as "[Custom] Usetaptrail". Google adds "[Custom]", and the name matches the site address. The
discovery page already says "TapTrail", and Gemini does not use it.

## Putting it live

Push to `main`. The production build runs the migration `20261229200000_connections` first, then builds. It adds one
empty column, so the version that is live in the meantime keeps working.

The Clerk settings above are already on. Until the deploy, the live site does not know sign-in tokens and refuses them.

## Moving to Clerk production and a new domain

Clerk production needs a domain of your own. `vercel.app` does not work for it. No address is written into the code: the
issuer comes from `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and the audience from `NEXT_PUBLIC_APP_URL`.

1. Set up the domain as in [custom-domain.md](custom-domain.md).
2. Create the production instance from the development one, and compare its settings with the table above. The two scopes
   and the MCP server (`https://<new domain>/api/mcp`) must exist there too.
3. Change both settings in Vercel in one go, with the new `CLERK_SECRET_KEY`, and deploy.
4. **Users get new IDs in a production instance.** Links, API keys and connected apps belong to the old IDs. Before the
   switch, move the users with Clerk's migration tool, which keeps the old ID as `external_id`, and map old IDs to new
   ones in the database. This needs its own plan and a rehearsal on a copy.
5. Everyone who signed in from an app connects it again. The issuer and the audience are both new, so old tokens are
   refused, which is right.
6. API keys keep working after step 4. Apps with the old address in their settings also keep working with a key, because
   `/api/` on the old address is not redirected.
7. Turn off registration in the development instance.
