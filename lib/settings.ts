// The trip's setup: everything that makes this site *this* trip (names, the Cup schedule, scorecards,
// map pins, the lodging example). It's saved on the trip row (trips.settings) by the setup wizard and
// the Trip desk. Anything not saved yet falls back to the defaults in lib/site.ts, lib/cup.ts,
// lib/courses.ts, lib/places.ts and lib/lodging.ts, so a brand-new site works before setup.
import { SITE } from "@/lib/site";
import { ROUNDS, FLIGHTS, DRAW, type Round } from "@/lib/cup";
import { COURSES, type Course } from "@/lib/courses";
import { ORIGIN, PLACES, type Place } from "@/lib/places";
import { EXAMPLE_LODGING } from "@/lib/lodging";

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
  };
}

// A word at the start of a sentence: "the organizer" -> "The organizer".
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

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
