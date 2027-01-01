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

Yellow belongs to the logo and to the drawings on the landing page. It is never on a button, a link or text.

The landing page has grounds of its own, all with a dark value: `landing` and `landing-dot` behind the hero, and `landing-green`, `landing-sun` and `landing-night` for cards, each with a text colour that stays readable on it. `tests/landing-sample.test.ts` checks that.

Dark mode has its own values: surfaces get lighter as they rise, and shadows matter less. A dark panel inside a light page gets the class `dark`. Text keeps a contrast of at least 4.5:1.

The pages for visitors of a link (`lib/links/visitor-page.ts`, `lib/images/page.ts`) are plain HTML and repeat a few of these values. Change them together.

## Type

Hanken Grotesk everywhere, served from our own site by `next/font`. Its I, l and 1 differ, which matters in short links. Headings are 600 and buttons 500. Only the hero of the landing page and its cards use 700. `text-display` and `text-title` scale with the window and are for public pages and single messages. The app uses 3xl for page titles (4xl from `sm`), 2xl for sections, lg for panel titles, and base for text. Labels use sentence case. Numbers in columns use `tabular-nums`.

## Space, corners and depth

- Spacing uses Tailwind's 4px steps. Panels pad 16px on phones and 20 to 28px above that.
- Corners: `md` 8px for small parts, `lg` 12px for fields, `xl` 20px for panels, `2xl` 28px for large cards. Buttons and switches are pills.
- `shadow-card` for panels, `shadow-lift` when one is hovered and for the floating bar, `shadow-float` for menus, dialogs and the statistics on the landing page.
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
- Only the hero of the landing page moves by itself: its cards drift and one word changes. Every other section enters once (`components/landing/enter.tsx`): mark a part with `data-enter`. Without scripts it simply stands there. It stops when it is off screen or the tab is hidden, and a button pauses it. Movement there uses `--ease-landing`.
- Everything that can be pressed dims at once (`:active` in `app/globals.css`), so a tap is answered before the work is done.
- `RouteProgress` draws a thin bar at the top when the next page takes longer than 80ms. Do not add a spinner for that.
- Dashboard and admin pages fade in over 180ms when the router brings them. A page that is loaded whole paints at once.
- A placeholder has the size of what replaces it, so nothing moves. Check it on a phone and a wide screen.
- Move and fade with `transform` and `opacity` only.
- With reduced motion, nothing slides or fades.

## Landing page

- The hero (`components/landing/hero.tsx`) is the bold part: a heading, one box for a long link, and tilted cards that show what one link can do. The cards come from the server and fly in with CSS, so they are in place without scripts. They never cover the text. From 1140px they stand around it, below that two or three stand in a row.
- A pasted link stays in sight on its way: box, sign-in page (`app/sign-in/page.tsx`), then a popup on the dashboard (`components/pending-link.tsx`). There the long address is pressed together and waits for the server, and the short one appears only when the link exists.
- The names and numbers of its cards come from `lib/landing/sample.ts`. New parts of the page use the same story.
- The field for the long link has no `name`, so an address never gets into a URL.
- Each section is one file in `components/landing/`, built with `Part`, `Heading` and `More` from `parts.tsx`. A section shows the thing itself and lets people use it; text only names it.
- From 1140px a dotted trail runs down the left margin, never through text, and ends above the last box. It is drawn in CSS and says nothing that the text does not.
- Show real parts, not pictures of them: the statistics come from the dashboard, the bio page from `bioBody()`, the posters from the studio, the pages of guarded links from `lib/links/visitor-page.ts`, the roles from `lib/docs/role-table.ts` and the limits from `lib/`. So the page changes when the product does.
- Choices are radio buttons or checkboxes, and CSS shows the answer (`group-has-[…:checked]`). They work without scripts and with the arrow keys. Write such classes out in full, because Tailwind reads them from the source.
- Sections are not in a `Suspense`. React would send them hidden, and `/#print` would lead to nothing until a script ran.
- "Sample data" stands once in each section that shows numbers. They add up; `tests/landing-sample.test.ts` checks it.
- `index-list.tsx` lists every feature with its guide. A new guide belongs there; `tests/landing.test.ts` notices when one is missing.
- General text says "your AI assistant". Apps are named only from `TESTED_APPS` in `lib/keys/connect.ts`.
- The sample on the landing page is Gaurav’s portfolio: real pages, made-up numbers, and QR codes that open it. Elsewhere example links are short names such as `/open-day`, and example addresses end in `.example`. Invent no other people.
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
