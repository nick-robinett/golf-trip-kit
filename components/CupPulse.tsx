"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { TRIP_SLUG, getPasscode } from "@/lib/board";
import { loadViewer } from "@/lib/viewer";
import { useSettings } from "@/components/Settings";
import { courseIn, dayName } from "@/lib/settings";
import { courseHandicap, toParText, totals, type Score } from "@/lib/scoring";
import { standings, type LiveRound } from "@/lib/formats";

// A quick check at the top of The Cup's Teams and Scores views: where the teams stand, and your own score.
// Team points come from every scored round tagged with a points round (lib/formats.ts), live as it's played;
// your score is your latest round.

type Team = { id: string; name: string };
type Cup = { teams: Team[]; golfers: { id: string; team: string | null }[] };
type RoundRow = { id: string; created_at: string; cup_round?: string | null; players: { golfer_id: string; last_at: string | null }[] };

// Fired by the Scores view after a save or a new round, so the score check up top stays current.
export const SCORES_CHANGED = "cup:scores-changed";
type RoundFull = { course_id: string; players: { golfer_id: string; tee: string; handicap_index: number | null }[]; scores: Score[] };

export default function CupPulse() {
  const [teams, setTeams] = useState<{ name: string; points: number }[] | null>(null);
  const [mine, setMine] = useState<string | null>(null);
  const [mineSub, setMineSub] = useState("");
  const { courses, draw, rounds: schedule } = useSettings();

  useEffect(() => {
    const args = { p_slug: TRIP_SLUG, p_passcode: getPasscode() };
    const loadTeams = async () => {
      const cup = (await supabase.rpc("get_cup", args)).data as Cup | null;
      const drafted = !!cup?.teams?.length && cup.golfers.some((g) => g.team && cup.teams.some((t) => t.id === g.team));
      if (!drafted) { setTeams([]); return; }
      const all = ((await supabase.rpc("get_rounds", args)).data as RoundRow[] | null) ?? [];
      const tagged = Array.isArray(all) ? all.filter((r) => r.cup_round && schedule.some((x) => x.id === r.cup_round && x.points[0] > 0)) : [];
      const live = (await Promise.all(tagged.map((r) => supabase.rpc("get_round", { ...args, p_round_id: r.id }).then(({ data }) => data as LiveRound | null))))
        .filter((r): r is LiveRound => !!r && Array.isArray(r.scores));
      const table = standings(schedule, cup!.teams, cup!.golfers, live, (id) => courseIn(courses, id) ?? null);
      setTeams(table.map((t) => ({ name: t.name, points: Math.round(t.points * 10) / 10 })));
    };
    loadTeams();
    const loadMine = async () => {
      // You: the invite-link golfer, or the signed-in organizer's linked golfer.
      const v = await loadViewer();
      const me = v.kind === "golfer" ? v.me : v.kind === "organizer" ? v.me : null;
      if (!me) { setMine("—"); setMineSub("open your invite link"); return; }
      const rounds = ((await supabase.rpc("get_rounds", args)).data as RoundRow[] | null) ?? [];
      // Your round: the one you most recently entered a score in; if none scored yet, the newest you're in.
      const mineRounds = rounds.filter((r) => r.players.some((p) => p.golfer_id === me.id));
      const lastAt = (r: RoundRow) => r.players.find((p) => p.golfer_id === me.id)?.last_at ?? "";
      const latest = [...mineRounds].sort((a, b) => lastAt(b).localeCompare(lastAt(a)) || b.created_at.localeCompare(a.created_at))[0];
      if (!me?.id || !latest) { setMine("—"); setMineSub("no rounds yet"); return; }
      const round = (await supabase.rpc("get_round", { ...args, p_round_id: latest.id })).data as RoundFull | null;
      const course = round ? courseIn(courses, round.course_id) : null;
      const p = round?.players.find((x) => x.golfer_id === me.id);
      if (!round || !course || !p) { setMine("—"); setMineSub("no rounds yet"); return; }
      const ch = courseHandicap(p.handicap_index, course.tees.find((t) => t.name === p.tee), course.par);
      const t = totals(course, round.scores.filter((s) => s.golfer_id === me.id), ch);
      if (!t.thru) { setMine("—"); setMineSub(`${course.name} · not started`); return; }
      setMine(toParText(t.toPar));
      setMineSub(`thru ${t.thru} · ${course.name}${ch !== null ? ` · net ${toParText(t.netToPar)}` : ""}`);
    };
    loadMine();
    const both = () => { loadMine(); loadTeams(); };
    window.addEventListener(SCORES_CHANGED, both);
    return () => window.removeEventListener(SCORES_CHANGED, both);
  }, [courses, schedule]);

  return (
    <div className="panel cup-pulse">
      <div className="cup-pulse-teams">
        <span className="cup-pulse-label">The Cup</span>
        {teams === null ? <b className="cup-pulse-muted">…</b> : teams.length === 0 ? (
          <><b className="cup-pulse-muted">Teams drafted {dayName(draw.day)}</b><small>Everyone starts level</small></>
        ) : (
          <ol>
            {teams.map((t) => <li key={t.name}><span>{t.name}</span><b>{t.points}</b></li>)}
          </ol>
        )}
      </div>
      <div className="cup-pulse-me">
        <span className="cup-pulse-label">You</span>
        <b>{mine ?? "…"}</b>
        <small>{mineSub}</small>
      </div>
    </div>
  );
}
