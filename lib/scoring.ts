// Scoring math for The Cup: course handicap, strokes received per hole, net, and how a score reads.
import type { Course, Tee } from "@/lib/courses";

export const MAX_INDEX = 20; // handicaps top out at 20 for the trip

// World Handicap System course handicap: index × slope / 113 + (course rating − par), rounded.
// Uses the men's rating unless a tee only has a women's rating.
export function courseHandicap(index: number | null, tee: Tee | undefined, par: number): number | null {
  if (index === null || !tee) return null;
  const r = tee.men ?? tee.women;
  if (!r) return null;
  return Math.round(Math.min(index, MAX_INDEX) * (r.slope / 113) + (r.rating - par));
}

// Strokes a player gets on a hole: one on every hole whose stroke index is within their course handicap,
// two where it wraps past 18. Plus handicaps (negative) give strokes back on the easiest holes.
export function strokesOn(ch: number | null, holeHcp: number): number {
  if (!ch) return 0;
  if (ch > 0) return Math.floor(ch / 18) + (holeHcp <= ch % 18 ? 1 : 0);
  return holeHcp > 18 + ch ? -1 : 0;
}

export type Score = { golfer_id: string; hole: number; strokes: number; putts: number; fairway: boolean | null; gir: boolean | null; penalties: number | null; updated_by?: string | null; updated_at?: string };

export function toParText(diff: number): string {
  return diff === 0 ? "E" : diff > 0 ? `+${diff}` : String(diff);
}

// eagle / birdie / par / bogey / double, for the little circles and squares on the card.
export function scoreKind(strokes: number, par: number): "eagle" | "birdie" | "par" | "bogey" | "double" {
  const d = strokes - par;
  return d <= -2 ? "eagle" : d === -1 ? "birdie" : d === 0 ? "par" : d === 1 ? "bogey" : "double";
}

// Running totals for one player across the holes they've played.
export function totals(course: Course, scores: Score[], ch: number | null) {
  const played = scores.filter((s) => s.strokes);
  const gross = played.reduce((a, s) => a + s.strokes, 0);
  const parPlayed = played.reduce((a, s) => a + (course.holes[s.hole - 1]?.par ?? 0), 0);
  const recv = played.reduce((a, s) => a + strokesOn(ch, course.holes[s.hole - 1]?.hcpMen ?? 18), 0);
  const putts = played.reduce((a, s) => a + s.putts, 0);
  return { thru: played.length, gross, toPar: gross - parPlayed, net: gross - recv, netToPar: gross - recv - parPlayed, putts };
}
