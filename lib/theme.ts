// The site's look: a color preset (optionally with your own accent color) and an optional logo.
// Saved in trips.settings.theme by the setup wizard. Every page reads the colors as CSS variables
// (set on <html> by app/layout.tsx); the map, the link preview image and the icons use them directly.

export type Theme = {
  preset: string;      // one of THEMES' ids
  accent?: string;     // your own accent color (#rrggbb), over the preset's
  logo?: string;       // a small image as a data: URL, shown in place of the flag badge
};

export type Palette = {
  ink: string;     // page background
  deep: string;    // badges and raised areas
  card: string;    // cards and forms
  cream: string;   // text
  accent: string;  // headings, highlights, the flag
  fairway: string; // the green on the badge and the backdrop
};

type MapColors = { ground: string; forest: string; park: string; water: string; building: string; golf: string };
export const THEMES: { id: string; label: string; colors: Palette; map?: Partial<MapColors> }[] = [
  {
    id: "midnight", label: "Midnight", colors: { ink: "#0c1726", deep: "#17304a", card: "#10203a", cream: "#f2f5f8", accent: "#7cc6e8", fairway: "#a5d67c" },
    map: { ground: "#142a45", forest: "#172c44", park: "#1b3550", water: "#1c4060", building: "#203a55", golf: "#3f6b2f" }, // the original hand-picked map
  },
  { id: "pine", label: "Pine", colors: { ink: "#0c1a13", deep: "#1c3a2a", card: "#11251a", cream: "#f3f1e8", accent: "#d9b46a", fairway: "#9ccc7a" } },
  { id: "desert", label: "Desert", colors: { ink: "#1d1410", deep: "#4a2d20", card: "#2a1c15", cream: "#f7efe6", accent: "#f0a868", fairway: "#c3cf7a" } },
  { id: "links", label: "Links", colors: { ink: "#12191e", deep: "#2a3a44", card: "#19232a", cream: "#eef3f2", accent: "#9fd8c9", fairway: "#b6d88d" } },
  { id: "clubhouse", label: "Clubhouse", colors: { ink: "#1a0d12", deep: "#4a1d2a", card: "#26131a", cream: "#f6eee8", accent: "#e3c27a", fairway: "#a8cf86" } },
];

export const DEFAULT_THEME: Theme = { preset: "midnight" };

const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (v: unknown): v is string => typeof v === "string" && HEX.test(v);

export function palette(theme: Theme | undefined): Palette {
  const base = (THEMES.find((t) => t.id === theme?.preset) ?? THEMES[0]).colors;
  return isHex(theme?.accent) ? { ...base, accent: theme.accent } : base;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
// "12 23 38": for CSS like rgb(var(--ink-rgb) / 0.6).
const channels = (hex: string) => rgb(hex).join(" ");
// "rgba(r,g,b,a)" for places that need a plain color string (the map).
export const alpha = (hex: string, a: number) => `rgba(${rgb(hex).join(",")},${a})`;
// A color part-way from a to b (t = 0..1).
export function mix(a: string, b: string, t: number) {
  const [x, y] = [rgb(a), rgb(b)];
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("");
}

// The CSS variables for a palette, for <html style>. Only what differs from the stylesheet's defaults matters,
// but setting them all keeps it simple.
export function cssVars(p: Palette): Record<string, string> {
  return {
    "--ink": p.ink, "--ink-rgb": channels(p.ink),
    "--deep": p.deep, "--card": p.card, "--card-2": mix(p.card, p.deep, 0.35),
    "--cream": p.cream, "--cream-rgb": channels(p.cream), "--cream-soft": `rgb(${channels(p.cream)} / 0.76)`,
    "--accent": p.accent, "--accent-rgb": channels(p.accent),
    "--fairway": p.fairway, "--fairway-rgb": channels(p.fairway),
    "--panel": `rgb(${channels(p.ink)} / 0.62)`, "--panel-solid": `rgb(${channels(p.ink)} / 0.82)`,
    "--line": `rgb(${channels(p.cream)} / 0.18)`, "--blank": `rgb(${channels(p.cream)} / 0.22)`,
  };
}

// Map colors worked out from the palette: dark ground, a touch of green for parks and golf, the accent for water.
// A preset can fix its own (Midnight keeps the original hand-picked map) unless you've chosen your own accent.
export function mapColors(p: Palette, presetId?: string) {
  const preset = THEMES.find((t) => t.id === presetId);
  const fixed = preset && preset.colors.accent === p.accent ? preset.map ?? {} : {};
  return {
    ground: mix(p.ink, p.deep, 0.45),
    forest: mix(p.ink, p.deep, 0.55),
    park: mix(p.ink, p.deep, 0.8),
    water: mix(p.deep, p.accent, 0.22),
    building: mix(p.deep, p.cream, 0.08),
    golf: mix(p.deep, p.fairway, 0.45),
    ...fixed,
    cream: p.cream,
    accent: p.accent,
    fairway: p.fairway,
    ink: p.ink,
  };
}
