import type { Palette, Theme } from "@/lib/bio/design";

type Template = { id: string; name: string; text: string; theme: Theme };

const palette = (bg: string, bg2: string, card: string, text: string, accent: string): Palette => ({ bg, bg2, card, text, accent });
const base = { mode: "auto", font: "sans", shape: "round", spacing: "normal", shadow: "none", button: "card", background: "plain", align: "center", portrait: "circle" } as const;
const make = (id: string, name: string, text: string, light: Palette, dark: Palette, look: Partial<Theme> = {}): Template => ({
  id, name, text, theme: { ...base, ...look, template: id, light, dark },
});

/** Ready looks. Each has a light and a dark side, and each is checked for readable text in the tests. */
export const templates: Template[] = [
  make("plain", "Plain", "Quiet and white", palette("#ffffff", "#f2f2f0", "#ffffff", "#171717", "#14704b"), palette("#0a0a0a", "#161616", "#141414", "#f5f5f5", "#7fd1ab")),
  make("billboard", "Billboard", "Big, loud and solid", palette("#ffd400", "#ffb800", "#ffffff", "#111111", "#111111"), palette("#1a1a1a", "#000000", "#262626", "#ffd400", "#ffd400"), {
    font: "narrow", shape: "square", shadow: "hard", align: "left",
  }),
  make("festival", "Festival", "Warm and colourful", palette("#ffe1ec", "#ffe9b8", "#ffffff", "#4a1033", "#c2185b"), palette("#3a0d2b", "#54240d", "#4d1a3c", "#ffe9f2", "#ff9ec4"), {
    font: "rounded", shape: "pill", button: "solid", background: "fade", spacing: "airy",
  }),
  make("night", "Late night", "Dark on every device", palette("#14162b", "#232750", "#1f2240", "#eceefb", "#9db2ff"), palette("#14162b", "#232750", "#1f2240", "#eceefb", "#9db2ff"), {
    mode: "dark", background: "fade", shadow: "soft",
  }),
  make("window", "Window", "Glass over soft colours", palette("#cfe3ff", "#ead7ff", "#ffffff", "#1b2440", "#3949ab"), palette("#10203d", "#2c1746", "#26345a", "#eef2ff", "#a9b8ff"), {
    button: "glass", background: "fade", shadow: "soft", shape: "round",
  }),
  make("notebook", "Notebook", "Lined paper for students", palette("#fbfaf3", "#cfdcec", "#ffffff", "#1f2d4d", "#c8402f"), palette("#1b2233", "#33405c", "#242d42", "#eef1f8", "#ff9d8f"), {
    font: "slab", shape: "soft", background: "lines", align: "left", spacing: "tight",
  }),
  make("terminal", "Terminal", "For developers", palette("#f3f5f4", "#c9d3ce", "#ffffff", "#12201a", "#0b6b46"), palette("#0c1210", "#22322b", "#121b17", "#d6f5e5", "#56d79a"), {
    font: "mono", shape: "soft", button: "outline", background: "dots", align: "left", spacing: "tight",
  }),
  make("studio", "Studio", "For creators and makers", palette("#efe7ff", "#d9ccff", "#ffffff", "#2a1457", "#6a35d4"), palette("#1d1033", "#321a5c", "#2b184d", "#f3edff", "#c9a8ff"), {
    font: "rounded", shape: "round", shadow: "hard", button: "card",
  }),
  make("desk", "Front desk", "For a business", palette("#f4f6f9", "#e3e9f1", "#ffffff", "#14263d", "#1d4f91"), palette("#0f1927", "#1a293d", "#182537", "#eaf1fa", "#8dbbf5"), {
    shape: "soft", shadow: "soft",
  }),
  make("gallery", "Gallery", "Pictures first, for a portfolio", palette("#f6f5f2", "#e9e7e1", "#ffffff", "#1e1e1c", "#1e1e1c"), palette("#121211", "#1e1e1c", "#1b1b19", "#f2f1ec", "#f2f1ec"), {
    font: "serif", shape: "square", button: "outline", spacing: "airy", align: "left",
  }),
  make("garden", "Garden", "Green and calm", palette("#e8f1e1", "#d3e4c6", "#f8fbf5", "#1d3322", "#2f6b3c"), palette("#13211a", "#1f3628", "#1b2e23", "#e6f3e6", "#9bd6a3"), {
    font: "serif", background: "fade", shape: "round",
  }),
  make("coast", "Coast", "Clear and fresh", palette("#e2f4f6", "#c6e7ec", "#ffffff", "#0c3540", "#00687a"), palette("#07242c", "#0d3a46", "#0e323c", "#dff5f9", "#74d3e3"), {
    button: "solid", shape: "pill", background: "dots",
  }),
  make("postcard", "Postcard", "For travel photos", palette("#eef3f6", "#d5e2ea", "#ffffff", "#1c2f3c", "#a8431f"), palette("#15212a", "#213440", "#1e2e39", "#eaf2f7", "#ffb08f"), {
    font: "elegant", shape: "soft", shadow: "soft", portrait: "arch", spacing: "airy",
  }),
  make("film", "Film", "Dark, with large pictures", palette("#101010", "#242424", "#1c1c1c", "#f7f7f7", "#ffcf3f"), palette("#101010", "#242424", "#1c1c1c", "#f7f7f7", "#ffcf3f"), {
    mode: "dark", font: "heavy", shape: "square", portrait: "square", align: "left", spacing: "tight",
  }),
  make("scrapbook", "Scrapbook", "Photos with a personal note", palette("#f3ecff", "#dccdf5", "#ffffff", "#33214f", "#8a2f7c"), palette("#231833", "#3a2a52", "#302244", "#f5eeff", "#f4a6e6"), {
    font: "hand", shape: "soft", shadow: "hard", background: "dots", portrait: "soft",
  }),
];

export const firstTheme = templates[0].theme;
/** Undefined for a template that a later version took away. The page keeps its look. */
export const findTemplate = (id: string) => templates.find((template) => template.id === id);
