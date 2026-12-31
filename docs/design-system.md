# TapTrail design system

Calm and mostly black, white and grey, with a lot of empty space. Green is the only accent. The logo is two offset trail marks: hikers paint them on a tree to say "the trail turns here", which is what a short link does.

Tokens live in `app/globals.css`. Components use the token names, never raw colours.

## Colour

| Token | Light | Dark | Used for |
| --- | --- | --- | --- |
| `background` | `#ffffff` | `#0a0a0a` | The page |
| `card` | `#ffffff` | `#141414` | Panels, set apart by their border |
| `popover` | `#ffffff` | `#1c1c1c` | Menus and dialogs above panels |
| `muted` | `#f5f5f5` | `#1f1f1f` | Quiet wells and switches |
| `accent` | `#eeeeee` | `#2a2a2a` | Hover, and the current page |
| `foreground` | `#171717` | `#f5f5f5` | Text |
| `muted-foreground` | `#5c5c5c` | `#a3a3a3` | Secondary text |
| `border` | `#e5e5e5` | `#292929` | Thin lines |
| `input` | `#8a8a8a` | `#757575` | Edges of fields, at least 3:1 |
| `primary` | `#171717` | `#f5f5f5` | Main buttons only |
| `trail` | `#14704b` | `#7fd1ab` | The accent: links, focus, chosen options, active links, unique visitors |
| `trail-soft` | `#5a9c7d` | `#3f8465` | Repeat clicks |
| `trail-tint` | `#e6f3ec` | `#173527` | Behind a chosen option, bars in lists |

Yellow belongs to the logo and to nothing else in the interface. Dark mode has its own values: surfaces get lighter as they rise, and shadows matter less. A dark panel inside a light page gets the class `dark`. Text keeps a contrast of at least 4.5:1.

The pages for visitors of a link (`lib/links/visitor-page.ts`, `lib/images/page.ts`) are plain HTML and repeat a few of these values. Change them together.

## Type

Hanken Grotesk everywhere, served from our own site by `next/font`. Its I, l and 1 differ, which matters in short links. Headings are 600 and buttons 500; nothing is bolder. `text-display` and `text-title` scale with the window and are for public pages and single messages. The app uses 3xl for page titles (4xl from `sm`), 2xl for sections, lg for panel titles, and base for text. Labels use sentence case. Numbers in columns use `tabular-nums`.

## Space, corners and depth

- Spacing uses Tailwind's 4px steps. Panels pad 16px on phones and 20 to 28px above that.
- Corners: `md` 8px for small parts, `lg` 12px for fields, `xl` 20px for panels, `2xl` 28px for large cards. Buttons and switches are pills.
- `shadow-card` for panels, `shadow-lift` when one is hovered and for the floating bar, `shadow-float` for menus, dialogs and the product view.
- Targets are 44px tall on phones and at least 36px with a mouse.

## Shared parts

- `HeaderFrame`: the bar on every page. Flat at the top, a floating rounded bar after scrolling. Only its background changes.
- `MessagePage`: one message on an empty page, such as 404. `MessagePanel`: the same inside the dashboard, for empty, missing and failed.
- `PageHead`: the title of every dashboard and admin page, with its controls beside it.
- `components/links-states.tsx`: placeholders for pages that are loading.

- Buttons that lead to a deletion or a block: `danger` (red text, thin border) opens the question, `destructive` (red ground) is the answer. A list never shows rows of red ground.
- A chosen option has a green edge on `trail-tint`. Solid green is not used for choices.

## Icons

Lucide at 16 or 20px in the colour of their text. A button with only an icon always has a label for screen readers.

## Motion

- `ease-out-soft` for everything. 150ms for colour, 250ms for menus, about 400ms for charts.
- Nothing on the landing page moves by itself.
- Everything that can be pressed dims at once (`:active` in `app/globals.css`), so a tap is answered before the work is done.
- `RouteProgress` draws a thin bar at the top when the next page takes longer than 80ms. Do not add a spinner for that.
- Dashboard and admin pages fade in over 180ms when the router brings them. A page that is loaded whole paints at once.
- A placeholder has the size of what replaces it, so nothing moves. Check it on a phone and a wide screen.
- Move and fade with `transform` and `opacity` only.
- With reduced motion, nothing slides or fades.

## Landing page

- Centred and quiet. The one bold thing is the product view (`components/landing-product.tsx`), drawn by the dashboard's own parts, so it changes when the dashboard does.
- Each card of the grid holds a small working or real example, and the cards differ in width. Sample numbers add up; `tests/landing.test.ts` checks it.
- General text says "your AI assistant". Apps are named only from `TESTED_APPS` in `lib/keys/connect.ts`.
- Example links are short names such as `/open-day`, and example addresses end in `.example`.
- Posters are drawn by the studio's own code (`components/landing-art.tsx`), loaded when they are nearly on screen. Their boxes have the right shape from the start.
- The page is the same for everyone and does not wait for the sign-in check. `components/visitor.tsx` only changes the buttons for people who are signed in.
- Image links and the safe-link check are mentioned only if their keys are set when the site is built.
- Share images are white with thin squared lines. Those of the guides are drawn from their titles in `app/docs/share-image`.

## Sign in and sign up

- `AuthShell`: the form on one side, a note with one small example (`components/auth-examples.tsx`) on the other. Below `lg` only the form is shown.
- `GoogleButton` (`components/google-sign-in.tsx`) is the only way in. It keeps its size while it waits.
- `AppQuestion` (`components/app-question.tsx`) asks before an AI app is connected. It names the app, what it may do, the account and where the app goes next. **Cancel** and **Allow** have the same size.

## Docs

- `app/docs/layout.tsx` draws the header, sidebar, search and footer once. `DocsPage` draws one guide, with "On this page" and previous and next.
- Wide screens have three columns: 14.5rem sidebar, text of at most 70 characters, 13rem list of headings. Below `xl` the headings move into a closed list under the title. Below `lg` the sidebar becomes a drawer.
- On the docs home each group is a plain row, "Start here" first: its name on the left, its guides on the right.
- The drawer and the search are the browser's own popovers, so they open before any script has loaded.
- Search: Ctrl K or Cmd K on every docs page. It loads its index (about 15 KB) when it is first opened.
- `AppPicker` shows how to connect each AI app, on the Assistants page. `Status` says "Tested" in green or "Not tested yet" in grey, never by colour alone.
- `Command` is for text to copy into a terminal, file or chat. It marks `YOUR_KEY`.

## Cookie notice

`CookieNotice` is one small floating card in the root layout: a sentence, **Got it** and **Learn more**. It has no "Accept" or "Decline", because every cookie is needed. A new cookie also goes into the table on the privacy page. If it is not strictly needed, the card must become a real choice first.

## Blog

- Covers are drawings of 800 by 450 in `lib/blog/covers.ts`: thin squared lines, black and grey, and green for the one thing that matters. The page uses theme colours, and the share image uses the light ones.
- `PostRow` shows a post in a list: date, title and text, with its cover small on the right from `sm` up. The article itself has no cover, so the text starts at once.
- The `post` class in `app/globals.css` styles text that comes from Markdown. Lines are at most 68 characters long.
