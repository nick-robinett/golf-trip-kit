// How each round is played and scored, the recommended trip plans, and team points from live scores.
// A round's `play` says how its team score is worked out; rounds saved before it existed are read from
// their format text ("4-person scramble" → scramble).
import type { Round } from "@/lib/cup";
import type { Course } from "@/lib/courses";
import { courseHandicap, strokesOn, type Score } from "@/lib/scoring";
import { WEEKDAYS, newId } from "@/lib/setup";

export type Play = "scramble" | "bestball" | "stableford" | "stroke";

export const PLAYS: Record<Play, { label: string; short: string; format: string; teamScore: string; groups: string; allowance: string; lowWins: boolean }> = {
  scramble: {
    label: "Scramble", short: "Everyone hits, play the best shot. Relaxed and quick.",
    format: "4-person scramble", teamScore: "One score per group, no handicaps. A team's groups are added together.",
    groups: "Your team, all four together", allowance: "No handicap", lowWins: true,
  },
  bestball: {
    label: "Best ball", short: "Everyone plays their own ball; the best net score on each hole counts.",
    format: "4-person best ball", teamScore: "Best net score in your group on each hole. A team's groups are added together.",
    groups: "Your team, in fours", allowance: "Full course handicap", lowWins: true,
  },
  stableford: {
    label: "Stableford", short: "Points per hole for net par or better. A blow-up hole costs nothing.",
    format: "Net stableford", teamScore: "Everyone's points added: net par 2, birdie 3, eagle 4, bogey 1.",
    groups: "Mixed groups", allowance: "Full course handicap", lowWins: false,
  },
  stroke: {
    label: "Stroke play", short: "Every shot counts. The classic, and it sets the individual title.",
    format: "Individual stroke play", teamScore: "Best 3 net scores on each team, every hole.",
    groups: "Mixed groups", allowance: "Full course handicap", lowWins: true,
  },
};

export function playOf(r: Pick<Round, "format"> & { play?: Play }): Play {
  if (r.play && r.play in PLAYS) return r.play;
  const f = r.format.toLowerCase();
  if (f.includes("scramble")) return "scramble";
  if (f.includes("stableford")) return "stableford";
  if (f.includes("best ball") || f.includes("best-ball") || f.includes("fourball") || f.includes("four-ball")) return "bestball";
  return "stroke";
}

// A play's defaults, for a round that switches to it.
export function withPlay(r: Round, play: Play): Round {
  const p = PLAYS[play];
  return { ...r, play, format: p.format, teamScore: r.points[0] > 0 ? p.teamScore : "", groups: p.groups, allowance: p.allowance };
}

// ---------- Recommended plans ----------

export type PlanAsk = {
  arrive: string;          // "Thu"
  leave: string;           // "Sun"
  arriveGolf: boolean;     // a fun 9 the evening you arrive
  leaveGolf: boolean;      // a morning round the day you leave
  perDay: 1 | 2;           // rounds on each full day (2 = 36 holes)
  team: boolean;           // a team cup: rounds pay team points
  solo: boolean;           // an individual title: low net over the stroke rounds, played in flights
                           // (neither = just for fun)
  plays: Play[];           // formats to use; empty = mix it up
};

export const DEFAULT_ASK: PlanAsk = { arrive: "Thu", leave: "Sun", arriveGolf: true, leaveGolf: false, perDay: 2, team: true, solo: true, plays: [] };

// The days from arrival to leaving, wrapping past Sunday ("Fri" → "Mon": Fri Sat Sun Mon). At most 7.
export function tripDays(arrive: string, leave: string): string[] {
  const a = WEEKDAYS.indexOf(arrive as (typeof WEEKDAYS)[number]);
  const b = WEEKDAYS.indexOf(leave as (typeof WEEKDAYS)[number]);
  if (a < 0 || b < 0) return [];
  const n = ((b - a + 7) % 7) + 1;
  return Array.from({ length: n }, (_, i) => WEEKDAYS[(a + i) % 7]);
}

// Turns the answers into rounds: a fun scramble the night you arrive, then the points rounds, mixing the
// chosen formats (stroke play in the middle sets the individual title; a scramble to finish keeps the
// last day loose). Courses from the scorecards are used in turn.
export function recommendPlan(ask: PlanAsk, courses: Pick<Course, "name" | "holes">[]): Round[] {
  const days = tripDays(ask.arrive, ask.leave);
  if (!days.length) return [];
  const slots: { day: string; when: string; holes: 9 | 18; fun: boolean }[] = [];
  if (ask.arriveGolf) slots.push({ day: days[0], when: "About 5 PM", holes: 9, fun: true });
  const full = days.slice(1, ask.leaveGolf ? days.length : -1);
  for (const [i, day] of full.entries()) {
    const last = ask.leaveGolf && i === full.length - 1;
    slots.push({ day, when: "Morning", holes: 18, fun: false });
    if (ask.perDay === 2 && !last) slots.push({ day, when: "Afternoon", holes: 18, fun: false });
  }
  if (days.length === 1 && !slots.length) slots.push({ day: days[0], when: "Morning", holes: 18, fun: false });

  const real = slots.filter((s) => !s.fun);
  const order = pickPlays(ask.plays.length ? ask.plays : ["bestball", "stableford", "stroke", "scramble"], real.length, ask.team, ask.solo);
  const full18 = courses.filter((c) => c.holes.length === 18).map((c) => c.name);
  const nines = courses.filter((c) => c.holes.length === 9).map((c) => c.name);
  const taken: string[] = [];
  let k = 0;
  // The flights round: mid-trip when there's a team cup too, otherwise the last stroke round (the finale).
  const strokeAt = ask.team ? order.indexOf("stroke") : order.lastIndexOf("stroke");

  return slots.map((s) => {
    const play: Play = s.fun ? "scramble" : order[k];
    const n = s.fun ? -1 : k++;
    const pays = !s.fun && ask.team;
    const solo = !s.fun && ask.solo && play !== "scramble";
    const title = s.fun ? "Welcome scramble" : n === real.length - 1 && real.length > 1 ? `Final ${PLAYS[play].label.toLowerCase()}` : n === 0 ? "Opening round" : `Round ${n + 1}`;
    const id = newId(`${s.day}-${s.when}`, taken);
    taken.push(id);
    const course = s.fun ? nines[0] ?? full18[0] : full18.length ? full18[n % full18.length] : "";
    const p = PLAYS[play];
    return {
      id, day: s.day, when: s.when, holes: s.holes, title,
      play, format: s.fun ? "Ice breaker · 4-person scramble" : p.format,
      course: course || "Course to be confirmed", courseNote: "",
      counts: [...(pays ? (["team"] as const) : []), ...(solo ? (["individual"] as const) : [])],
      teamScore: pays ? p.teamScore : "", groups: s.fun ? "Whoever's there" : p.groups, allowance: p.allowance,
      points: pays ? [6, 4, 2] : [0, 0, 0],
      titleRound: ask.solo && n === (strokeAt >= 0 ? strokeAt : -2),
    } satisfies Round;
  });
}

// Spreads the chosen formats over the rounds: stroke play lands mid-trip, a scramble last.
function pickPlays(chosen: Play[], n: number, team: boolean, solo: boolean): Play[] {
  if (n <= 0) return [];
  const uniq = [...new Set(chosen)];
  if (solo && !team) return Array.from({ length: n }, (_, i) => (uniq.includes("stroke") ? "stroke" : uniq[i % uniq.length]));
  const middle = uniq.filter((p) => p !== "scramble");
  const out: Play[] = [];
  for (let i = 0; i < n; i++) out.push(middle.length ? middle[i % middle.length] : uniq[0]);
  if (uniq.includes("scramble") && n > 1) out[n - 1] = "scramble";
  if (uniq.includes("stroke") && n > 2 && !out.slice(0, -1).includes("stroke")) out[Math.floor((n - 1) / 2)] = "stroke";
  return out;
}

// A short line for the plan preview: "Fri · 2 rounds · Best ball, Stableford".
export function planSummary(rounds: Round[]): string[] {
  const byDay = new Map<string, Round[]>();
  for (const r of rounds) byDay.set(r.day, [...(byDay.get(r.day) ?? []), r]);
  return [...byDay.entries()].map(([d, rs]) => `${d} · ${rs.map((r) => `${r.holes} holes ${PLAYS[playOf(r)].label.toLowerCase()}${r.counts.length ? "" : " for fun"}`).join(", then ")}`);
}

// ---------- Team points from live scores ----------

export type LiveRound = {
  cup_round: string | null;
  course_id: string;
  players: { golfer_id: string; tee: string; handicap_index: number | null }[];
  scores: Score[];
};
export type Standing = { id: string; name: string; points: number; rounds: { round: string; place: number; score: number; thru: number }[] };

const stableford = (net: number, par: number) => Math.max(0, 2 + par - net);

// One team's score in one schedule round, from every scored group tagged with it. Lower is better except
// stableford. `thru` is the fewest holes any counted player has done.
function teamScore(play: Play, groups: LiveRound[], members: Set<string>, courseOf: (id: string) => Course | null, bestOf = 3) {
  let total = 0, thru = 99, any = false;
  const perHole = new Map<string, number[]>(); // for stroke play: every member's net, by hole (across groups)
  for (const g of groups) {
    const course = courseOf(g.course_id);
    if (!course) continue;
    const mine = g.players.filter((p) => members.has(p.golfer_id));
    if (!mine.length) continue;
    const ch = new Map(mine.map((p) => [p.golfer_id, play === "scramble" ? 0 : courseHandicap(p.handicap_index, course.tees.find((t) => t.name === p.tee), course.par) ?? 0]));
    const done = mine.map((p) => g.scores.filter((s) => s.golfer_id === p.golfer_id).length);
    for (const h of course.holes) {
      const nets = mine.flatMap((p) => {
        const s = g.scores.find((x) => x.golfer_id === p.golfer_id && x.hole === h.n);
        return s ? [s.strokes - strokesOn(ch.get(p.golfer_id) ?? 0, h.hcpMen)] : [];
      });
      if (!nets.length) continue;
      any = true;
      if (play === "scramble" || play === "bestball") total += Math.min(...nets);
      else if (play === "stableford") total += nets.reduce((a, n) => a + stableford(n, h.par), 0);
      else perHole.set(`${h.n}`, [...(perHole.get(`${h.n}`) ?? []), ...nets.map((n) => n - h.par)]);
    }
    thru = Math.min(thru, play === "scramble" || play === "bestball" ? Math.max(...done) : Math.min(...done));
  }
  if (play === "stroke") for (const nets of perHole.values()) total += [...nets].sort((a, b) => a - b).slice(0, bestOf).reduce((a, n) => a + n, 0);
  return any ? { score: total, thru: thru === 99 ? 0 : thru } : null;
}

// Points for every team: each points round ranks the teams that have scores in it; tied teams split the
// points for the places they share. Live while rounds are still going.
export function standings(rounds: Round[], teams: { id: string; name: string }[], golfers: { id: string; team: string | null }[], live: LiveRound[], courseOf: (id: string) => Course | null): Standing[] {
  const out: Standing[] = teams.map((t) => ({ id: t.id, name: t.name, points: 0, rounds: [] }));
  for (const r of rounds.filter((x) => x.points[0] > 0)) {
    const groups = live.filter((g) => g.cup_round === r.id);
    if (!groups.length) continue;
    const play = playOf(r);
    const scored = out.flatMap((t) => {
      const members = new Set(golfers.filter((g) => g.team === t.id).map((g) => g.id));
      const s = teamScore(play, groups, members, courseOf);
      return s ? [{ t, ...s }] : [];
    });
    scored.sort((a, b) => (PLAYS[play].lowWins ? a.score - b.score : b.score - a.score));
    let i = 0;
    while (i < scored.length) {
      let j = i;
      while (j + 1 < scored.length && scored[j + 1].score === scored[i].score) j++;
      const share = r.points.slice(i, j + 1).reduce((a, p) => a + (p ?? 0), 0) / (j - i + 1);
      for (let k = i; k <= j; k++) {
        scored[k].t.points += share;
        scored[k].t.rounds.push({ round: r.title, place: i + 1, score: scored[k].score, thru: scored[k].thru });
      }
      i = j + 1;
    }
  }
  return out.sort((a, b) => b.points - a.points);
}

// ---------- Starter templates ----------
// Common shapes of a golf trip. Picking one fills in the planner's answers; every answer stays changeable,
// and every round can be edited after "Start from this plan".
export const TEMPLATES: { id: string; label: string; blurb: string; ask: PlanAsk }[] = [
  {
    id: "cup", label: "The Cup weekend",
    blurb: "A fun 9 the night you arrive, two days of 36 for team points and an individual title, a scramble to finish.",
    ask: { arrive: "Thu", leave: "Sun", arriveGolf: true, leaveGolf: false, perDay: 2, team: true, solo: true, plays: [] },
  },
  {
    id: "easy", label: "Easy pace",
    blurb: "One round a day in team formats that keep everyone in it. Afternoons free for the pool.",
    ask: { arrive: "Thu", leave: "Sun", arriveGolf: false, leaveGolf: true, perDay: 1, team: true, solo: false, plays: ["bestball", "stableford", "scramble"] },
  },
  {
    id: "marathon", label: "All the golf",
    blurb: "36 holes every full day and a last round before you leave. For groups who came to play.",
    ask: { arrive: "Thu", leave: "Sun", arriveGolf: true, leaveGolf: true, perDay: 2, team: true, solo: true, plays: ["bestball", "stroke", "stableford", "scramble"] },
  },
  {
    id: "solo", label: "Individual championship",
    blurb: "Stroke play every day, low net wins. Flights for the last round, so every handicap has a race.",
    ask: { arrive: "Thu", leave: "Sun", arriveGolf: false, leaveGolf: true, perDay: 1, team: false, solo: true, plays: ["stroke"] },
  },
  {
    id: "fun", label: "Just for fun",
    blurb: "No points, no pressure. Scrambles and best ball, one a day.",
    ask: { arrive: "Fri", leave: "Sun", arriveGolf: false, leaveGolf: true, perDay: 1, team: false, solo: false, plays: ["scramble", "bestball"] },
  },
];

// Why the plan looks the way it does, in a few short lines, so the organizer can judge it.
export function planReasons(ask: PlanAsk, plan: Round[]): string[] {
  const out: string[] = [];
  const real = plan.filter((r) => r.counts.length || r.holes === 18);
  const plays = real.map((r) => playOf(r));
  if (ask.arriveGolf) out.push("A fun 9 on arrival gets everyone loose. Late flights don't cost anyone points.");
  if (ask.perDay === 2) out.push("36-hole days are long: book carts and an early first tee time.");
  if (ask.team && plays[plays.length - 1] === "scramble" && plays.length > 1) out.push("A scramble last keeps every team in it until the final hole.");
  if (ask.solo && plays.includes("stroke")) out.push(ask.team ? "Stroke play mid-trip sets the individual title and the flights, with golf still to come." : "Stroke play counts every shot, so the individual title is a fair fight.");
  if (ask.team && plays.includes("stableford")) out.push("Stableford caps a blow-up hole, so one bad hole doesn't sink a team.");
  if (!ask.team && !ask.solo) out.push("No points anywhere. Add a team cup or an individual title later if the group wants one.");
  if (ask.team && plan.some((r) => r.points[0] > 0)) out.push(`Every points round pays 6, 4 and 2, so no single round decides the cup.`);
  return out.slice(0, 4);
}
