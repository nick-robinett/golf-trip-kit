// The trip's setup: everything that makes this site *this* trip (names, the Cup schedule, scorecards,
// map pins, the lodging example). It's saved on the trip row (trips.settings) by the setup wizard and
// the Trip desk. Anything not saved yet falls back to the defaults in lib/site.ts, lib/cup.ts,
// lib/courses.ts, lib/places.ts and lib/lodging.ts, so a brand-new site works before setup.
import { SITE } from "@/lib/site";
import { ROUNDS, FLIGHTS, DRAW, type Round } from "@/lib/cup";
import { COURSES, type Course } from "@/lib/courses";
import { ORIGIN, PLACES, type Place } from "@/lib/places";
import { EXAMPLE_LODGING } from "@/lib/lodging";
import { DEFAULT_THEME, isHex, type Theme } from "@/lib/theme";

export type Site = typeof SITE;
export type Flight = (typeof FLIGHTS)[number];
export type Draw = typeof DRAW;
export type Origin = typeof ORIGIN;
export type Lodging = typeof EXAMPLE_LODGING;

export type TripSettings = {
  site: Site;
  rounds: Round[];
  flights: Flight[];
  draw: Draw;
  courses: Course[];
  origin: Origin;
  places: Place[];
  lodging: Lodging;
  theme: Theme;
  scheduled: boolean; // true once setup saves the rounds; until then the days aren't shown anywhere
  saved: boolean; // false until the organizer saves anything in setup (the site then invites them to set it up)
};

export const DEFAULT_SETTINGS: TripSettings = {
  site: SITE,
  rounds: ROUNDS,
  flights: FLIGHTS,
  draw: DRAW,
  courses: COURSES,
  origin: ORIGIN,
  places: PLACES,
  lodging: EXAMPLE_LODGING,
  theme: DEFAULT_THEME,
  scheduled: false,
  saved: false,
};

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const nonEmpty = <T,>(v: unknown, fallback: T[]): T[] => (Array.isArray(v) && v.length ? (v as T[]) : fallback);

// Saved settings over the defaults, one section at a time. Objects merge field by field (so a saved
// site with only a name keeps the default year); lists replace the default list when they have items.
// Places may be saved as an empty list on purpose (no map pins), so that one keeps an empty list.
export function mergeSettings(raw: unknown): TripSettings {
  const s = isObj(raw) ? raw : {};
  const d = DEFAULT_SETTINGS;
  return {
    site: { ...d.site, ...(isObj(s.site) ? (s.site as Partial<Site>) : {}) },
    rounds: nonEmpty<Round>(s.rounds, d.rounds),
    flights: nonEmpty<Flight>(s.flights, d.flights),
    draw: { ...d.draw, ...(isObj(s.draw) ? (s.draw as Partial<Draw>) : {}) },
    courses: nonEmpty<Course>(s.courses, d.courses),
    origin: { ...d.origin, ...(isObj(s.origin) ? (s.origin as Partial<Origin>) : {}) },
    places: Array.isArray(s.places) ? (s.places as Place[]) : d.places,
    lodging: { ...d.lodging, ...(isObj(s.lodging) ? (s.lodging as Partial<Lodging>) : {}) },
    theme: cleanTheme(s.theme),
    scheduled: Array.isArray(s.rounds) && s.rounds.length > 0,
    saved: Object.keys(s).length > 0,
  };
}

// Only well-formed values get through: a preset id, a #rrggbb accent, and an image data: URL for the logo.
function cleanTheme(raw: unknown): Theme {
  if (!isObj(raw)) return DEFAULT_THEME;
  const t: Theme = { preset: typeof raw.preset === "string" ? raw.preset : DEFAULT_THEME.preset };
  if (isHex(raw.accent)) t.accent = raw.accent;
  if (typeof raw.logo === "string" && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(raw.logo)) t.logo = raw.logo;
  return t;
}

// A word at the start of a sentence: "the organizer" -> "The organizer".
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// The individual round played in flights: the one marked titleRound, else the last round that counts
// for the individual title.
export const titleRoundId = (rounds: Round[]) =>
  (rounds.find((r) => r.titleRound) ?? [...rounds].reverse().find((r) => r.counts.includes("individual")))?.id ?? null;

// Short day chips ("Thu") to full names for headings.
const DAY_NAMES: Record<string, string> = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" };
export const dayName = (day: string) => DAY_NAMES[day] ?? day;

// "Thursday to Sunday", from the saved schedule; empty until there is one.
export function tripSpan(s: Pick<TripSettings, "rounds" | "draw" | "site" | "scheduled">): string {
  if (!s.scheduled) return "";
  const days = itinerary(s);
  return days.length > 1 ? `${days[0].label} to ${days[days.length - 1].label}` : days[0]?.label ?? "";
}

// The trip day by day, in plain words, from the rounds and the draw: arrival on the first day, the rounds
// each day, the draw on its day, and leaving the day after the last round.
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export function itinerary(s: Pick<TripSettings, "rounds" | "draw" | "site">) {
  const days = [...new Set([...s.rounds.map((r) => r.day), s.draw.day])].sort((a, b) => {
    const ia = s.rounds.findIndex((r) => r.day === a), ib = s.rounds.findIndex((r) => r.day === b);
    return (ia < 0 ? -1 : ia) - (ib < 0 ? -1 : ib);
  });
  const list = days.map((day, i) => {
    const rounds = s.rounds.filter((r) => r.day === day).map((r) => `${r.title.toLowerCase()} (${r.holes} holes)`);
    const parts = [...(i === 0 ? [`arrive at ${s.site.house}`] : []), ...rounds];
    let text = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0] ?? "";
    if (day === s.draw.day) text = text ? `${text}, then ${s.draw.title.toLowerCase()}` : s.draw.title;
    return { day, label: dayName(day), text: cap(text) + "." };
  });
  const last = WEEK.indexOf(days[days.length - 1]);
  if (last >= 0) list.push({ day: WEEK[(last + 1) % 7], label: dayName(WEEK[(last + 1) % 7]), text: "Depart." });
  return list;
}

export const courseIn = (courses: Course[], id: string) => courses.find((c) => c.id === id) ?? null;

// The Cup's headline numbers, worked out from the rounds.
export function cupNumbers(rounds: Round[]) {
  const points = rounds.filter((r) => r.points[0] > 0);
  return {
    totalHoles: rounds.reduce((n, r) => n + r.holes, 0),
    individualHoles: rounds.filter((r) => r.counts.includes("individual")).reduce((n, r) => n + r.holes, 0),
    maxPoints: points.reduce((n, r) => n + r.points[0], 0),
    pointRounds: points.length,
    places: (points[0]?.points ?? [0, 0, 0]) as [number, number, number],
  };
}
