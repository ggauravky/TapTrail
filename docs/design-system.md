# TapTrail design system

The look comes from trail markers and road signs. Hikers paint two offset marks on a tree to say "the trail turns here", which is what a short link does. That is the logo. Overpass, the typeface, descends from the lettering on road signs.

Tokens live in `app/globals.css`. Components use the token names, never raw colours.

## Colour

| Token | Light | Dark | Used for |
| --- | --- | --- | --- |
| `background` | `#f2f5f3` | `#101412` | The page |
| `card` | `#ffffff` | `#181d1a` | Panels on the page |
| `popover` | `#ffffff` | `#212824` | Menus and dialogs above panels |
| `muted` | `#e6ebe8` | `#232a26` | Quiet wells and switches |
| `foreground` | `#15201a` | `#e8eeea` | Text |
| `muted-foreground` | `#54625b` | `#9daca4` | Secondary text |
| `primary` | `#1c5a43` | `#86cfae` | Main buttons, focus, unique visitors |
| `trail-soft` | `#629b80` | `#3f7d62` | Repeat clicks |
| `sign` | `#17513b` | `#14402f` | Large green signs |
| `marker` | `#f2b705` | `#f2b705` | Trail marks: active links, the current page, the busiest day |

Yellow means "marked". It is never used as decoration, and only the landing page uses it for a button. Text keeps a contrast of at least 4.5:1.

## Type

Overpass everywhere. `text-display` and `text-title` are for the landing page and scale with the window. The app uses 3xl for page titles, 2xl for sections, lg for panel titles, and base for text. Labels use sentence case. Numbers in columns use `tabular-nums`.

Overpass sits high on its line, so buttons and pills add `pt-[0.2em]` to centre their letters.

## Space, corners and depth

- Spacing uses Tailwind's 4px steps. Panels pad 16px on phones and 20 to 28px above that.
- Corners: 10px for controls, 14px for panels, 18 to 28px for signs.
- `shadow-card` for panels, `shadow-lift` when one is hovered, `shadow-float` for menus, dialogs and the demo.
- Targets are 44px tall on phones and at least 36px with a mouse.

## Icons

Lucide at 16 or 20px in the colour of their text. A button with only an icon always has a label for screen readers.

## Motion

- `ease-out-soft` for everything. 150ms for colour, 250ms for menus, about 400ms for charts.
- The landing page has one demo, a signpost, which can be paused. Nothing else there moves by itself.
- With reduced motion, the demo shows its result and nothing slides.

## Landing page

- The signpost is the one bold element: the short link is the board on top, each source is an arm, each click a painted mark. The share image shows it too.
- Example links are short names such as `/open-day`, never made-up addresses.
- QR codes and posters are drawn by the studio's own code (`components/landing-art.tsx`), loaded when they are nearly on screen. Their boxes have the right shape from the start.
- The page is the same for everyone and does not wait for Clerk. `components/visitor.tsx` only changes the buttons for people who are signed in.
- Image links and the safe-link check are mentioned only if their keys are set when the site is built.
