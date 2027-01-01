import { describe, expect, it, vi } from "vitest";
import nextConfig from "@/next.config";
import { step } from "@/components/use-bio-draft";
import { asKind, cardFace, duplicated, faceWith, firstTitle, isShown, type LinkFacts } from "@/lib/bio/cards";
import { contrast } from "@/lib/bio/colors";
import { contrastProblems, DIM_SAFE, inTime, linkItems, pictureIds, reconcile, sameTheme, withPictures, type Card, type Design } from "@/lib/bio/design";
import { designSchema, readDesign } from "@/lib/bio/design-schema";
import type { PublicCard, PublicPage } from "@/lib/bio/find";
import { iconFor } from "@/lib/bio/icons";
import { cleanText } from "@/lib/bio/limits";
import { checkName, nameIdeas, shapeOf } from "@/lib/bio/names";
import { moved } from "@/lib/bio/order";
import { bioHtml } from "@/lib/bio/page";
import { coloursFrom, dimFor, fromHsl } from "@/lib/bio/pixels";
import { firstTheme, templates } from "@/lib/bio/templates";
import { BIO_STYLE, bioBody, themeCss } from "@/lib/bio/view";
import { RESERVED } from "@/lib/links/code";
import { sourceName, toCopySource } from "@/lib/links/source";
import { codeFrom, pageNameFrom } from "@/lib/reports/reasons";

vi.mock("@/lib/bio/actions", () => ({ publishPage: async () => ({}), saveDraft: async () => ({}) }));

const APP = "https://taptrail.test";

describe("names of bio pages", () => {
  it.each([["Gokul", "gokul"], [" @maya-k ", "maya-k"], ["a1b", "a1b"], ["x".repeat(30), "x".repeat(30)], ["scunthorpe", "scunthorpe"]])(
    "%s becomes %s",
    (typed, value) => expect(checkName(typed)).toEqual({ ok: true, value }),
  );
  it.each([
    "", "ab", "x".repeat(31), "-maya", "maya-", "ma--ya", "maya k", "ma.ya", "mаya" /* Cyrillic а */, "माया", "me@site.example", "../admin", "maya/x",
    "admin", "ADMIN", "adm1n", "ad-min", "dashboard", "official", "0fficial", "taptrail", "tap-trail-help", "taptrai1",
    "fuck", "fuckyou", "f-u-c-k", "sh1t", "nazi-club", "paypal-login", "paypa1", "g00gle",
  ])("refuses %s", (typed) => expect(checkName(typed).ok).toBe(false));

  it("keeps every reserved word", () => {
    for (const word of RESERVED) expect(checkName(word).ok, word).toBe(false);
  });
  it("sees that two names look the same", () => {
    for (const other of ["GOKUL", "g0kul", "go-kul", "gokuI"]) expect(shapeOf(other), other).toBe(shapeOf("gokul"));
    expect(shapeOf("rnaya")).toBe(shapeOf("maya"));
    expect(shapeOf("gokul2")).not.toBe(shapeOf("gokul"));
  });
});

describe("the public page", () => {
  const card: PublicCard = { kind: "link", size: "wide", code: "abc", title: "Shop", text: "shop.example", icon: "link", image: null, locked: false, clicks: null, expiresAt: null, from: null, until: null };
  const page: PublicPage = { name: "maya", ownerId: "user_secret", title: null, about: null, photo: null, cover: null, backdrop: null, theme: firstTheme, cards: [card], files: {} };
  const attack = `"><script>alert(1)</script><img src=x onerror='x'>&`;

  it("never lets text from people become HTML", () => {
    const kinds = (["link", "featured", "social", "heading", "text", "image"] as const).map((kind) => ({ ...card, kind, title: attack, text: attack }));
    const html = bioHtml({ ...page, title: attack, about: attack, cards: kinds }, APP);
    expect(html.match(/<script>/g)).toHaveLength(1); // Our own theme script.
    expect(html).not.toMatch(/<img src=x|onerror='/);
    expect(html).toContain("&#60;script&#62;");
  });
  it("leads to the short link with the source bio, and shows counts only when asked", () => {
    const html = bioBody(page);
    expect(html).toContain('href="/abc?via=bio"');
    expect(html).toContain('<small dir="auto">shop.example</small>');
    expect(html).not.toMatch(/\bclicks?</);
    expect(bioBody({ ...page, cards: [{ ...card, clicks: 1 }] })).toContain("1 click<");
    expect(bioBody({ ...page, cards: [{ ...card, clicks: 1234 }] })).toContain("1,234 clicks<");
  });
  it("has one main part, none in the preview, says nothing about its owner, and is kept out of search engines", () => {
    const html = bioHtml(page, APP);
    expect(html.match(/<main/g)).toHaveLength(1);
    expect(bioBody(page, true)).not.toContain("<main");
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(html).toContain(`${APP}/p/maya/card`);
    expect(html).not.toMatch(/user_secret|dashboard/);
    expect(bioHtml(page, APP, true)).toContain("/dashboard/bio");
    expect(bioBody({ ...page, cards: [] })).toContain("No links here yet.");
  });
});

const base = { size: "wide", hidden: false, from: null, until: null } as const;
const id = (n: number) => `00000000-0000-7000-8000-00000000000${n}`;
const linkCard = (n: number, title = `Link ${n}`): Card => ({ ...base, id: `c${n}`, kind: "link", linkId: id(n), title, note: "", icon: null, image: null });
const design = (...cards: Card[]): Design => ({ v: 1, title: "", about: "", photo: null, cover: null, backdrop: null, highlight: null, showCounts: false, theme: firstTheme, cards });
const plain = { title: "", about: "", photo: null, showCounts: false };

describe("cards", () => {
  const link: LinkFacts = { code: "abc", open: true, host: "www.instagram.com", locked: false, image: false, clicks: null };
  it("take the logo of their address, or the chosen one, or none", () => {
    const one = linkCard(1) as Extract<Card, { kind: "link" }>;
    expect(cardFace(one, link)).toMatchObject({ icon: "instagram", text: "instagram.com", code: "abc" });
    expect(cardFace({ ...one, icon: "none" }, link).icon).toBeNull();
    expect(cardFace({ ...one, icon: "star" }, link).icon).toBe("star");
  });
  it("keep where a locked or limited link leads to themselves", () => {
    expect(cardFace(linkCard(1), { ...link, locked: true, host: null })).toMatchObject({ icon: "lock", text: "Needs a password" });
    expect(cardFace(linkCard(1), { ...link, host: null })).toMatchObject({ icon: "link", text: "" });
    expect(firstTitle({ ...link, host: null })).toBe("abc");
    expect(firstTitle(link)).toBe("Instagram");
  });
  it("do not say the same thing twice", () => expect(cardFace(linkCard(1, "instagram.com"), link).text).toBe(""));
  it("are left out when hidden, empty or without a working link", () => {
    expect(isShown(linkCard(1), link)).toBe(true);
    expect(isShown({ ...linkCard(1), hidden: true }, link)).toBe(false);
    expect(isShown(linkCard(1), { ...link, open: false })).toBe(false);
    expect(isShown(linkCard(1))).toBe(false);
    expect(isShown({ ...base, id: "t", kind: "text", text: "" })).toBe(false);
  });
  it("can be copied and changed to another kind without losing the link", () => {
    const twice = duplicated(design(linkCard(1), linkCard(2)), "c1", "new");
    expect(twice.cards.map((card) => card.id)).toEqual(["c1", "new", "c2"]);
    expect(linkItems(twice)).toHaveLength(2);
    expect(asKind(asKind(linkCard(1), "social"), "featured")).toMatchObject({ kind: "featured", linkId: id(1), title: "Link 1" });
  });
});

describe("pictures, the cover and the icons", () => {
  type Picture = Extract<Card, { kind: "image" }>;
  const shot: Picture = { ...base, id: "p", kind: "image", image: id(7), alt: "", caption: "", linkId: id(1), words: "over", shape: "square", ratio: 1.5, x: 50, y: 50 };
  const link: LinkFacts = { code: "abc", open: true, host: "shop.example", locked: false, image: false, clicks: null };
  const draw = (change: Partial<Picture> = {}, facts: LinkFacts | undefined = link) => {
    const face = cardFace({ ...shot, ...change }, facts);
    return bioBody({ name: "maya", title: null, about: null, photo: null, cover: null, backdrop: null, theme: firstTheme, cards: [{ ...face, image: face.image && `/x/${face.image}` }] });
  };
  const top = (n: number): Card => ({ ...base, id: `s${n}`, kind: "social", top: true, linkId: id(n), title: `Site ${n}`, icon: null, image: null });

  it("look the same as before in a design from before", () => {
    const old = (size: string) => readDesign({ ...design(), cover: undefined, cards: [{ id: "p", size, hidden: false, kind: "image", image: id(7), alt: "Sea", linkId: null }] })?.cards[0];
    expect(old("small")).toMatchObject({ size: "small", shape: "square", caption: "", x: 50, y: 50 });
    expect(old("wide")).toMatchObject({ size: "wide", shape: "wide" });
    expect(old("large")).toMatchObject({ size: "wide", shape: "square" });
    const { cards, cover } = readDesign({ ...design(), cover: undefined, cards: [{ ...base, id: "s", kind: "social", linkId: id(1), title: "X", icon: null, image: null }] })!;
    expect(cards[0]).toMatchObject({ top: false });
    expect(cover).toBeNull();
  });
  it("are stored the same way twice, or a page would always look changed", () => {
    const once = designSchema.parse(design({ ...shot, size: "large" }, top(1)));
    expect(JSON.stringify(designSchema.parse(once))).toBe(JSON.stringify(once));
    expect(once.cards[0]).toMatchObject({ size: "large", shape: "square" });
  });
  it("refuse numbers and words that could become styles", () => {
    for (const wrong of [{ x: "1%;color:red" }, { y: 101 }, { x: -1 }, { ratio: 0 }, { ratio: "1" }, { shape: "round" }, { words: "up" }]) {
      expect(designSchema.safeParse(design({ ...shot, ...wrong } as Card)).success, JSON.stringify(wrong)).toBe(false);
    }
    expect(designSchema.safeParse({ ...design(), cover: { image: "x", look: "above", x: 1, y: 1 } }).success).toBe(false);
  });
  it("lead to their link, and stay without it when it is closed", () => {
    expect(draw()).toContain('href="/abc?via=bio"');
    const closed = draw({}, { ...link, open: false });
    expect(closed).not.toContain("via=bio");
    expect(closed).toContain("/x/");
    expect(isShown(shot, { ...link, open: false })).toBe(true);
    expect(isShown(shot)).toBe(true);
  });
  it("always have a name for a reader, and say it once", () => {
    expect(draw({ caption: "Book" })).toMatch(/alt="" .*<b dir="auto">Book<\/b>/);
    expect(draw({ caption: "Book", alt: "A red book" })).toContain('alt="A red book"');
    expect(draw({ caption: "Book", words: "none" })).toContain('alt="Book"');
    expect(draw({ caption: "Book", words: "none" })).not.toContain("<b ");
    expect(draw()).toContain('alt="Picture"');
  });
  it("are cut where the owner wants, or not at all", () => {
    expect(draw()).not.toContain("object-position");
    expect(draw({ x: 20, y: 80 })).toContain('style="object-position:20% 80%"');
    expect(draw({ shape: "original" })).toContain("aspect-ratio:1.5");
    expect(draw({ caption: "Book", words: "under" })).toContain("as-square under");
    expect(draw({ words: "under" })).not.toContain(" under");
  });
  it("keep the picture when an older version of the app took the link away", () => {
    expect(reconcile(design(shot, linkCard(2)), plain, []).cards).toEqual([{ ...shot, linkId: null }]);
    expect(linkItems(design({ ...shot, caption: "Book", alt: "Red" }))[0].title).toBe("Book");
  });
  it("put profiles in a row under the name, outside the grid", () => {
    const cards = [top(1), top(2)].map((card) => cardFace(card, { ...link, host: "www.instagram.com" }));
    const html = bioBody({ name: "maya", title: null, about: null, photo: null, cover: { image: "/x/c", look: "behind", x: 10, y: 50 }, backdrop: null, theme: firstTheme, cards });
    expect(html.match(/class="dot"/g)).toHaveLength(2);
    expect(html).toContain('aria-label="Site 1"');
    expect(html).not.toMatch(/class="c |No links here yet/);
    expect(html).toContain('class="top behind"');
    expect(html).toContain("object-position:10% 50%");
    expect(asKind(top(1), "link")).not.toHaveProperty("top");
    expect(asKind(linkCard(1), "social")).toMatchObject({ top: false });
  });
});

describe("logos", () => {
  it.each([["instagram.com", "instagram"], ["www.github.com", "github"], ["m.youtube.com", "youtube"], ["x.com", "x"], ["in.linkedin.com", "briefcase"]])("%s", (host, icon) => expect(iconFor(host)).toBe(icon));
  it.each(["notinstagram.com", "instagram.com.evil.example", "example.com"])("none for %s", (host) => expect(iconFor(host)).toBeNull());
});

describe("templates", () => {
  it("has at least ten, each with another name", () => {
    expect(templates.length).toBeGreaterThanOrEqual(10);
    expect(new Set(templates.map(({ id: one }) => one)).size).toBe(templates.length);
  });
  it.each(templates)("$name is easy to read in light and dark, and can be stored", ({ id: name, theme }) => {
    expect(contrastProblems({ ...theme, mode: "auto" })).toEqual([]);
    expect(theme.template).toBe(name);
    expect(designSchema.safeParse({ ...design(), theme }).success).toBe(true);
    for (const css of [themeCss(theme), themeCss({ ...theme, mode: "auto" })]) {
      for (const block of css.match(/\{[^{}]*--bg:[^{}]*\}/g) ?? []) {
        const value = (key: string) => new RegExp(`--${key}:(#[0-9a-f]{6})`).exec(block)?.[1] ?? "";
        expect(contrast(value("soft"), value("bg")), block).toBeGreaterThanOrEqual(4.5);
        expect(contrast(value("on"), value("accent")), block).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
  it("warns about colours that are hard to read", () => {
    expect(contrastProblems({ ...firstTheme, mode: "light", light: { ...firstTheme.light, text: firstTheme.light.bg } }).length).toBeGreaterThan(0);
  });
});

describe("a stored design", () => {
  it("refuses code in colours, unknown choices, wrong ids and too many cards", () => {
    const theme = (light: object) => ({ ...design(), theme: { ...firstTheme, light: { ...firstTheme.light, ...light } } });
    for (const wrong of [
      theme({ bg: "red;}body{display:none" }), theme({ text: "url(//evil.example)" }),
      { ...design(), theme: { ...firstTheme, font: "Comic" } }, design({ ...linkCard(1), linkId: "x" } as Card),
      design(...Array.from({ length: 51 }, (_, at) => ({ ...linkCard(1), id: `c${at}` }))), design(linkCard(1), linkCard(1)), { v: 2 }, null,
    ]) expect(designSchema.safeParse(wrong).success, JSON.stringify(wrong)?.slice(0, 60)).toBe(false);
    expect(readDesign({ broken: true })).toBeNull();
  });
  it("cuts a long text, and never in the middle of an emoji", () => {
    const title = `${"x".repeat(59)}😀`;
    expect(designSchema.parse({ ...design(), title }).title).toBe("x".repeat(59));
    expect(designSchema.parse({ ...design(), title: "Hi 😀" }).title).toBe("Hi 😀");
  });
  it("follows changes that an older version of the app made to the list of links", () => {
    const before = design({ ...base, id: "h", kind: "heading", title: "Hi" }, linkCard(1), linkCard(2));
    const after = reconcile(before, { ...plain, title: "New" }, [{ linkId: id(2), title: "Renamed", hidden: true }, { linkId: id(3), title: "Third", hidden: false }]);
    expect(after.title).toBe("New");
    expect(after.cards.map((card) => [card.kind, "title" in card && card.title, card.hidden])).toEqual([["heading", "Hi", false], ["link", "Renamed", true], ["link", "Third", false]]);
  });
});

describe("galleries, dates and the one highlight", () => {
  const shot = (n: number, linkId: string | null = null) => ({ id: `s${n}`, image: id(n), alt: "", caption: `Shot ${n}`, linkId, x: 50, y: 20 });
  const gallery: Extract<Card, { kind: "gallery" }> = { ...base, id: "g", kind: "gallery", shape: "tall", pictures: [shot(4, id(1)), shot(5, id(2)), shot(6)] };
  const facts = (open: boolean): LinkFacts => ({ code: "abc", open, host: null, locked: false, image: false, clicks: null });
  const view = { name: "maya", title: null, about: null, photo: null, cover: null, backdrop: null, theme: firstTheme };

  it("draw every picture, and a link only where one works", () => {
    const html = bioBody({ ...view, cards: [faceWith(gallery, (link) => facts(link === id(1)))] });
    expect(html.match(/<img /g)).toHaveLength(3);
    expect(html.match(/<a class="box"/g)).toHaveLength(1);
    expect(html).toContain('tabindex="0" aria-label="3 pictures in a row"');
    expect(html).toContain("object-position:50% 20%");
  });
  it("never let a title become HTML", () => {
    const html = bioBody({ ...view, cards: [faceWith({ ...gallery, pictures: [{ ...shot(4), caption: "<script>", alt: '" onload="x' }] }, () => undefined)] });
    expect(html).not.toMatch(/<script>|" onload="/);
  });
  it("count their links and pictures, and keep a picture whose link is gone", () => {
    const page = { ...design(gallery), backdrop: { image: id(8), x: 50, y: 50, dim: 55 } };
    expect(linkItems(page)).toEqual([{ linkId: id(1), title: "Shot 4", hidden: false }, { linkId: id(2), title: "Shot 5", hidden: false }]);
    expect(pictureIds(page)).toEqual([id(8), id(4), id(5), id(6)]);
    const after = reconcile(page, plain, [{ linkId: id(2), title: "Shot 5", hidden: false }]);
    expect(after.cards).toHaveLength(1);
    expect(after.cards[0]).toMatchObject({ pictures: [{ linkId: null }, { linkId: id(2) }, { linkId: null }] });
    const erased = withPictures(page, new Set([id(5)]));
    expect([erased.backdrop, erased.cards[0]]).toMatchObject([null, { pictures: [{ id: "s5" }] }]);
  });
  it("are refused with more than ten pictures or with code in them", () => {
    const many = Array.from({ length: 11 }, (_, at) => ({ ...shot(4), id: `m${at}` }));
    for (const wrong of [{ ...gallery, pictures: many }, { ...gallery, shape: "x" }, { ...gallery, from: "tomorrow" }]) expect(designSchema.safeParse(design(wrong as Card)).success).toBe(false);
    expect(designSchema.safeParse({ ...design(), backdrop: { image: id(1), x: 50, y: 50, dim: 91 } }).success).toBe(false);
    expect(designSchema.parse(design({ ...gallery, size: "small" })).cards[0].size).toBe("wide");
  });
  it("show a card from its first moment and up to its last", () => {
    const [from, until] = ["2027-01-01T10:00:00.000Z", "2027-01-02T10:00:00.000Z"];
    const on = (time: string, dates = { from: from as string | null, until: until as string | null }) => inTime(dates, Date.parse(time));
    expect([on("2027-01-01T09:59:59Z"), on(from), on("2027-01-02T09:59:59Z"), on(until)]).toEqual([false, true, true, false]);
    expect([on(until, { from, until: null }), on(until, { from: null, until: null })]).toEqual([true, true]);
  });
  it("leave a design from before as it was", () => {
    const { backdrop, highlight, theme: { portrait, ...theme }, ...rest } = design(linkCard(1));
    expect([backdrop, highlight, portrait]).toEqual([null, null, "circle"]);
    const old = { ...rest, theme, cards: [{ id: "c1", kind: "link", size: "wide", hidden: false, linkId: id(1), title: "Link 1", note: "", icon: null, image: null }] };
    expect(readDesign(old)).toEqual(design(linkCard(1)));
    expect(bioBody({ ...view, cards: [cardFace(linkCard(1), facts(true))] })).not.toMatch(/backdrop|strip| lit/);
  });
  it("know a template again after it was stored", () => {
    const stored = readDesign({ ...design(), theme: templates[3].theme })!.theme;
    expect(sameTheme(stored, templates[3].theme)).toBe(true);
    expect(sameTheme({ ...stored, font: "hand" }, templates[3].theme)).toBe(false);
  });
  it("move only for people who allow motion, and stand still in the end", () => {
    expect(BIO_STYLE).toMatch(/@media \(prefers-reduced-motion:no-preference\)\{\.bio \.lit:after\{animation:bio-lit [^}]* 2\}\}/);
    expect(bioBody({ ...view, cards: [{ ...cardFace(linkCard(1), facts(true)), lit: true }] })).toContain(" lit\"");
  });
});

describe("colours and darkness from a picture", () => {
  const filled = (...colours: string[]) => colours.flatMap((hex) => Array.from({ length: 50 }, () => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).concat(255)).flat());

  it("are readable for every colour a picture can have", () => {
    for (let hue = 0; hue < 360; hue += 10) {
      for (const [saturation, lightness] of [[1, 0.5], [0.3, 0.8], [0.05, 0.3]]) {
        const { light, dark } = coloursFrom(filled(fromHsl(hue, saturation, lightness), fromHsl((hue + 120) % 360, 0.9, 0.5)));
        for (const background of ["plain", "fade"] as const) expect(contrastProblems({ ...firstTheme, background, light, dark })).toEqual([]);
        for (const { accent, bg, card } of [light, dark]) expect(Math.min(contrast(accent, bg), contrast(accent, card)), `${hue}`).toBeGreaterThanOrEqual(4.5);
        expect(designSchema.safeParse({ ...design(), theme: { ...firstTheme, light, dark } }).success).toBe(true);
      }
    }
  });
  it("stay grey for a grey picture, a see-through one and none at all", () => {
    for (const pixels of [filled("#808080"), filled("#ffffff"), filled("#ff0000").map((part, at) => (at % 4 === 3 ? 0 : part)), []]) {
      const { light } = coloursFrom(pixels);
      expect(new Set([light.accent.slice(1, 3), light.accent.slice(3, 5), light.accent.slice(5)]).size).toBe(1);
    }
  });
  it("ask for more black the brighter the picture is", () => {
    expect([dimFor(filled("#000000")), dimFor(filled("#ffffff")), dimFor([])]).toEqual([0, DIM_SAFE, 0]);
    expect(dimFor(filled("#808080"))).toBeGreaterThan(0);
    expect(dimFor(filled("#808080"))).toBeLessThan(DIM_SAFE);
  });
});

describe("undo and redo", () => {
  const start = { past: [], now: design(), future: [], group: null };
  const title = (text: string) => ({ type: "change" as const, to: (now: Design) => ({ ...now, title: text }), group: "title" });
  it("takes typing in one field as one step", () => {
    const typed = ["M", "Ma", "May"].reduce((state, text) => step(state, title(text)), start as Parameters<typeof step>[0]);
    expect(typed.past).toHaveLength(1);
    const back = step(typed, { type: "undo" });
    expect(back.now.title).toBe("");
    expect(step(back, { type: "redo" }).now.title).toBe("May");
    expect(step(step(typed, { type: "pause" }), title("Maya")).past).toHaveLength(2);
  });
  it("forgets what was undone after a new change, and does nothing without steps", () => {
    const changed = step(step(step(start, title("A")), { type: "undo" }), title("B"));
    expect(changed.future).toEqual([]);
    expect(step(start, { type: "undo" })).toBe(start);
    expect(step(start, { type: "change", to: (now) => now })).toBe(start);
  });
});

it("offers names that could be taken", () => {
  for (const typed of ["Maya Khan", "maya", "", "admin", "मा", "x"]) for (const name of nameIdeas(typed)) expect(checkName(name).ok, `${typed}: ${name}`).toBe(true);
  expect(nameIdeas("Maya Khan").length).toBeGreaterThan(0);
});

it("moves one entry and nothing else", () => {
  const list = ["a", "b", "c", "d"];
  expect(moved(list, 0, 2)).toEqual(["b", "c", "a", "d"]);
  expect(moved(list, 3, 0)).toEqual(["d", "a", "b", "c"]);
  for (const [from, to] of [[1, 1], [-1, 2], [0, 4], [4, 0]]) expect(moved(list, from, to)).toBe(list);
});

it("removes what nobody can see from a text", () => {
  expect(cleanText("  Maya\u202e \u0000 K\n\n ")).not.toMatch(/[\u202e\u0000]/);
  expect(cleanText("  Maya  ")).toBe("Maya");
});

describe("the source of a click", () => {
  it("is called Bio page, and no new copy can use it", () => {
    expect(sourceName("bio")).toBe("Bio page");
    expect(toCopySource("bio")).toBeNull();
    expect(toCopySource("Bio")).toBeNull();
    expect(toCopySource("whatsapp")).toBe("whatsapp");
  });
});

describe("reporting a page", () => {
  it.each([["@maya", "maya"], [`${APP}/@Maya-K`, "Maya-K"], ["taptrail.test/@maya/", "maya"], [`${APP}/%40maya`, "maya"]])("finds the name in %s", (typed, name) =>
    expect(pageNameFrom(typed, APP)).toBe(name),
  );
  it.each(["maya", `${APP}/maya`, "https://other.example/@maya", "me@site.example", "@", ""])("finds none in %s", (typed) =>
    expect(pageNameFrom(typed, APP)).toBeNull(),
  );
  it("still finds short links", () => expect(codeFrom(`${APP}/maya`, APP)).toBe("maya"));
});

it("serves /@name and /%40name from inside, with the strict browser rules", async () => {
  const config = nextConfig as unknown as { rewrites: () => Promise<{ source: string; destination: string }[]>; headers: () => Promise<{ source: string; headers: { key: string; value: string }[] }[]> };
  expect(await config.rewrites()).toEqual([{ source: "/@:name", destination: "/p/:name" }, { source: "/%40:name", destination: "/p/:name" }]);
  const rules = await config.headers();
  for (const source of ["/@:name", "/%40:name", "/p/:name"]) {
    const policy = rules.findLast((rule) => rule.source === source)?.headers.find(({ key }) => key === "Content-Security-Policy")?.value;
    expect(policy, source).toBeTruthy();
    expect(policy, source).not.toContain("script-src 'unsafe-inline'");
  }
});
