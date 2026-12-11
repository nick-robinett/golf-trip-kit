// Helpers for the setup wizard (/setup): blank items to add, checks before saving, and finding a spot on the map.
import type { Round } from "@/lib/cup";
import type { Course, Hole, Tee } from "@/lib/courses";

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

// The wizard's steps, in order. Each saves on its own, so the organizer can stop anywhere and come back.
export const STEPS = [
  { id: "names", label: "Names" },
  { id: "look", label: "Look" },
  { id: "group", label: "Group & dates" },
  { id: "schedule", label: "Schedule" },
  { id: "courses", label: "Scorecards" },
  { id: "lodging", label: "Lodging" },
  { id: "done", label: "Done" },
] as const;
export type StepId = (typeof STEPS)[number]["id"];

// A short id from a name, not already taken: "Pine Valley GC" -> "pine-valley-gc".
export function newId(name: string, taken: string[]): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "item";
  let id = base;
  for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`;
  return id;
}

export function blankRound(taken: string[]): Round {
  return {
    id: newId("round", taken), day: "Fri", when: "Morning", holes: 18, title: "", format: "Stroke play",
    course: "Course to be confirmed", courseNote: "", counts: ["individual", "team"], teamScore: "", groups: "",
    allowance: "Full course handicap", points: [6, 4, 2],
  };
}

// A standard par-72 layout to start from; the organizer changes what differs on the real scorecard.
const PARS_18 = [4, 4, 3, 5, 4, 4, 3, 4, 5, 4, 4, 3, 5, 4, 4, 3, 4, 5];
const SI_18 = [7, 3, 17, 1, 11, 9, 15, 5, 13, 8, 4, 18, 2, 12, 10, 16, 6, 14];
export function blankHoles(count: 9 | 18): Hole[] {
  const si9 = [...SI_18.slice(0, 9)].sort((a, b) => a - b); // rank the front nine's indexes 1..9
  return PARS_18.slice(0, count).map((par, i) => {
    const si = count === 18 ? SI_18[i] : si9.indexOf(SI_18[i]) + 1;
    return { n: i + 1, par, hcpMen: si, hcpWomen: si, yards: {} };
  });
}
export function blankTee(name = "White"): Tee {
  return { name, color: name === "White" ? "#f2f5f8" : "#2f6fd6", yards: 6200, men: { rating: 70.0, slope: 125 }, women: null };
}
export function blankCourse(taken: string[]): Course {
  return { id: newId("course", taken), name: "", kind: "", par: 72, tees: [blankTee()], holes: blankHoles(18) };
}

// What's wrong with a scorecard, in plain words (empty when it's fine to save).
export function courseProblems(c: Course): string[] {
  const out: string[] = [];
  const name = c.name.trim() || "A course";
  if (!c.name.trim()) out.push("Give each course a name.");
  if (c.holes.length !== 9 && c.holes.length !== 18) out.push(`${name} needs 9 or 18 holes.`);
  if (c.holes.some((h) => !Number.isInteger(h.par) || h.par < 3 || h.par > 6)) out.push(`${name}: every par is 3, 4, 5 or 6.`);
  for (const key of ["hcpMen", "hcpWomen"] as const) {
    const seen = c.holes.map((h) => h[key]).sort((a, b) => a - b);
    if (seen.some((v, i) => v !== i + 1)) {
      out.push(`${name}: the ${key === "hcpMen" ? "men's" : "women's"} stroke index must use each number from 1 to ${c.holes.length} once.`);
    }
  }
  if (!c.tees.length) out.push(`${name} needs at least one tee.`);
  const teeNames = c.tees.map((t) => t.name.trim());
  if (teeNames.some((t) => !t)) out.push(`${name}: give each tee a name.`);
  if (new Set(teeNames).size !== teeNames.length) out.push(`${name}: two tees have the same name.`);
  for (const t of c.tees) {
    const bad = (r: { rating: number; slope: number }) => !(r.rating >= 25 && r.rating <= 85 && r.slope >= 55 && r.slope <= 155);
    if (bad(t.men) || (t.women && bad(t.women))) out.push(`${name}, ${t.name || "a tee"}: rating is usually 30–80 and slope 55–155.`);
  }
  return out;
}

// A rough drive from the house: straight-line distance plus a third for roads, at about 40 mph.
// Shown as an estimate the organizer can change.
export function estimateDrive(from: { lat: number; lon: number }, to: { lat: number; lon: number }) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(rad(to.lat - from.lat) / 2) ** 2 + Math.cos(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.sin(rad(to.lon - from.lon) / 2) ** 2;
  const crow = 3958.8 * 2 * Math.asin(Math.sqrt(a));
  const miles = Math.round(crow * 1.33 * 10) / 10;
  return { miles, minutes: Math.max(1, Math.round((miles / 40) * 60)) };
}
