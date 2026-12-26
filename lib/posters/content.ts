import { z } from "zod";
import { designSchema, luminance, MIN_CONTRAST, PLAIN, type Design } from "@/lib/qr/design";

/** What a user can put on an advertising template. Where it goes is decided in scene.ts. */

export const TEMPLATES = ["poster", "post", "story", "table", "card", "flyer", "stickers"] as const;
export type Template = (typeof TEMPLATES)[number];

export const HEADING_MAX = 80;
export const TEXT_MAX = 300;
export const ACTION_MAX = 40;

const color = z.string().regex(/^#[0-9a-f]{6}$/);
/** One line: no line breaks or other control characters. */
const line = (max: number) =>
  z
    .string()
    .max(max)
    .transform((text) => text.normalize("NFC").replace(/[\p{Cc}\u2028\u2029]+/gu, " ").trim());

export const contentSchema = z
  .object({
    heading: line(HEADING_MAX),
    text: z
      .string()
      .max(TEXT_MAX)
      .transform((text) =>
        text
          .normalize("NFC")
          .replace(/\r\n?/g, "\n")
          .replace(/[^\P{Cc}\n]+/gu, " ")
          .replace(/\n{3,}/g, "\n\n")
          .trim(),
      ),
    /** The words next to the code, such as "Scan for tickets". */
    action: line(ACTION_MAX),
    main: color,
    accent: color,
    paper: color,
    /** How the code looks, or null when it follows the colours. */
    code: designSchema.nullable(),
  })
  .strict();

export type Content = z.infer<typeof contentSchema>;

const contrastOf = (a: string, b: string) => {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
};

/** The first of the wanted colours that can be read on `surface`, otherwise black or white. */
export const inkOn = (surface: string, ...wanted: string[]) =>
  wanted.find((ink) => contrastOf(ink, surface) >= MIN_CONTRAST) ??
  (contrastOf("#ffffff", surface) >= contrastOf("#111111", surface) ? "#ffffff" : "#111111");

/** `share` of 0 is all `from`, 1 is all `to`. */
export const mix = (from: string, to: string, share: number) =>
  `#${[1, 3, 5]
    .map((at) => {
      const [a, b] = [from, to].map((hex) => parseInt(hex.slice(at, at + 2), 16));
      return Math.round(a + (b - a) * share)
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;

/** The code's own style. It always sits on its own plain tile, whatever is around it. */
export const codeDesign = ({ code, main }: Content): Design =>
  code ?? { ...PLAIN, dots: "flowing", corners: "rounded", color: inkOn("#ffffff", main) };

export const templates: Record<
  Template,
  { name: string; size: string; sample: Content; /** Which texts the template shows. */ fields: ("heading" | "text" | "action")[] }
> = {
  poster: {
    name: "Event poster",
    size: "A3, 297 × 420 mm",
    fields: ["heading", "text", "action"],
    sample: {
      heading: "Night market by the river",
      text: "Friday 14 August, 18:00 to 23:00\nOld harbour, gate 3",
      action: "Scan for the full programme",
      main: "#1f2a5c",
      accent: "#ff8a3d",
      paper: "#fff6e6",
      code: null,
    },
  },
  post: {
    name: "Instagram post",
    size: "1080 × 1350 pixels",
    fields: ["heading", "text", "action"],
    sample: {
      heading: "New classes start in May",
      text: "Pottery, printing and drawing for beginners.",
      action: "Scan to book",
      main: "#0b5563",
      accent: "#f2b705",
      paper: "#eef6f5",
      code: null,
    },
  },
  story: {
    name: "Instagram story",
    size: "1080 × 1920 pixels",
    fields: ["heading", "text", "action"],
    sample: {
      heading: "Summer sale",
      text: "Everything up to half price, until Sunday.",
      action: "Scan to shop",
      main: "#b3263a",
      accent: "#ffc2a8",
      paper: "#fff8f3",
      code: null,
    },
  },
  table: {
    name: "Café table stand",
    size: "Two sides, 105 × 148 mm each",
    fields: ["heading", "text", "action"],
    sample: {
      heading: "Today’s menu",
      text: "Order at the counter when you are ready.",
      action: "Scan to see it",
      main: "#17513b",
      accent: "#f3e3c3",
      paper: "#fffdf7",
      code: null,
    },
  },
  card: {
    name: "Business card",
    size: "85 × 55 mm",
    fields: ["heading", "text", "action"],
    sample: {
      heading: "Maya Rao",
      text: "Interior design\nmaya@example.com",
      action: "Scan for my work",
      main: "#3b2a4d",
      accent: "#e58fb0",
      paper: "#ffffff",
      code: null,
    },
  },
  flyer: {
    name: "Flyer",
    size: "A5, 148 × 210 mm",
    fields: ["heading", "text", "action"],
    sample: {
      heading: "Learn to swim this summer",
      text: "Small groups for all ages.\nThe first lesson is free.",
      action: "Scan to find a class",
      main: "#1c5fa8",
      accent: "#ffcf4a",
      paper: "#f7fbff",
      code: null,
    },
  },
  stickers: {
    name: "Sticker sheet",
    size: "A4, 12 stickers of 60 × 66 mm",
    fields: ["heading"],
    sample: {
      heading: "How to use me",
      text: "",
      action: "",
      main: "#262626",
      accent: "#9be15d",
      paper: "#ffffff",
      code: null,
    },
  },
};
