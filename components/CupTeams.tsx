"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { TRIP_SLUG, getPasscode, initials } from "@/lib/board";
import { useSettings } from "@/components/Settings";
import { cupNumbers, dayName } from "@/lib/settings";

// The Cup's Teams view: who's on whose team, each golfer's score and each team's points.
// Before the team draw it shows the captains and the field; after, the standings and rosters.
// Scores and points stay at zero until scoring opens (once tee times are booked and the courses are set).

type CupGolfer = { id: string; name: string; status: string; team: string | null; handicap_index: number | null; has_ghin: boolean };
type Team = { id: string; name: string };
type Cup = { teams: Team[]; captains: string[]; golfers: CupGolfer[] };

const hcp = (g: CupGolfer) =>
  g.handicap_index === null ? "" : `${g.handicap_index < 0 ? "+" + Math.abs(g.handicap_index) : g.handicap_index}${g.has_ghin ? "" : "*"}`;
const byHcp = (a: CupGolfer, b: CupGolfer) => (a.handicap_index ?? 99) - (b.handicap_index ?? 99);

function Person({ g, captain, right }: { g: CupGolfer; captain?: boolean; right?: React.ReactNode }) {
  return (
    <li className="cup-person">
      <Link href={`/profile?g=${g.id}`} className="cup-person-link">
        <span className="me-ball">{initials(g.name)}</span>
        <span className="cup-person-name">
          {g.name}
          {captain && <em className="cup-cap">Captain</em>}
          {g.status === "maybe" && <em className="cup-maybe">Maybe</em>}
        </span>
      </Link>
      <span className="cup-person-hcp" title="Handicap index">{hcp(g)}</span>
      {right}
    </li>
  );
}

export default function CupTeams() {
  const [cup, setCup] = useState<Cup | null>(null);
  const [failed, setFailed] = useState(false);
  const { site: SITE, rounds, draw } = useSettings();
  const { maxPoints: MAX_POINTS, pointRounds: POINT_ROUNDS } = cupNumbers(rounds);
  useEffect(() => {
    supabase.rpc("get_cup", { p_slug: TRIP_SLUG, p_passcode: getPasscode() }).then(({ data, error }) => {
      if (error || !data || (data as { locked?: boolean }).locked) setFailed(true);
      else setCup(data as Cup);
    });
  }, []);

  if (failed) return <p className="gb-note">Teams couldn&apos;t load. Pull to refresh and try again.</p>;
  if (!cup) return <div className="loading">One moment…</div>;

  const going = cup.golfers;
  // Captains: the organizer's picks if set, else the three lowest handicaps.
  const picked = cup.captains.map((id) => going.find((g) => g.id === id)).filter((g): g is CupGolfer => !!g);
  const auto = [...going].filter((g) => g.handicap_index !== null).sort(byHcp);
  const captains = (picked.length ? [...picked, ...auto.filter((g) => !picked.includes(g))] : auto).slice(0, 3);
  // Captains are only named once everyone going has a handicap in, so the three lowest are the real three lowest.
  const withHcp = going.filter((g) => g.handicap_index !== null).length;
  const allIn = going.length > 0 && withHcp === going.length;
  const isCaptain = (g: CupGolfer) => allIn && captains.some((c) => c.id === g.id);
  const drafted = cup.teams.length > 0 && going.some((g) => g.team && cup.teams.some((t) => t.id === g.team));
  const scoreNote = (
    <p className="gb-note">Scores open once tee times are booked and the courses are set. Then everyone enters their scores hole by hole for every round, and the points fill in here.</p>
  );

  if (!drafted) {
    const field = going.filter((g) => !isCaptain(g)).sort(byHcp);
    return (
      <>
        <section>
          <p className="hole">The draw</p>
          <h2>{dayName(draw.day)} · {draw.when.split(" · ")[0]}</h2>
          <div className="panel cup-pre">
            <p>Teams are drafted at {SITE.house}. The three lowest handicaps captain and pick snake-style, with everyone&apos;s handicap on the board so it stays even.</p>
          </div>
        </section>
        <section>
          <p className="hole">Captains</p>
          {allIn ? (
            <ul className="panel cup-people">
              {captains.map((g) => <Person key={g.id} g={g} captain />)}
            </ul>
          ) : (
            <div className="panel cup-pre cup-hcp-progress">
              <p><b>Named once everyone&apos;s handicap is in.</b> Add yours on your profile and the three lowest captain the draw.</p>
              <div className="cup-meter" role="img" aria-label={`${withHcp} of ${going.length} handicaps in`}>
                <span style={{ width: `${going.length ? (withHcp / going.length) * 100 : 0}%` }} />
              </div>
              <small>{withHcp} of {going.length} handicaps in</small>
            </div>
          )}
        </section>
        <section>
          <p className="hole">The field</p>
          <ul className="panel cup-people">
            {field.map((g) => <Person key={g.id} g={g} />)}
          </ul>
          <p className="gb-note">Handicap index from each golfer&apos;s profile. * means self-reported. Tap a name to see their profile.</p>
          {scoreNote}
        </section>
      </>
    );
  }

  // Drafted: standings (points stay at zero until scoring opens) and each team's roster.
  const teams = cup.teams.map((t) => {
    const members = going.filter((g) => g.team === t.id).sort((a, b) => Number(isCaptain(b)) - Number(isCaptain(a)) || byHcp(a, b));
    return { ...t, members, captain: members.find(isCaptain) ?? null, points: 0 };
  });
  const undrafted = going.filter((g) => !g.team || !cup.teams.some((t) => t.id === g.team));

  return (
    <>
      <section>
        <p className="hole">Standings</p>
        <h2>The race for the Cup</h2>
        <ol className="panel cup-standings">
          {teams.map((t, i) => (
            <li key={t.id}>
              <span className="cup-rank">{i + 1}</span>
              <span className="cup-team-name">{t.name}<small>{t.captain ? `Captain ${t.captain.name}` : `${t.members.length} golfers`}</small></span>
              <span className="cup-team-pts"><b>{t.points}</b><small>pts</small></span>
            </li>
          ))}
        </ol>
        <p className="gb-note">{POINT_ROUNDS} rounds pay points, {MAX_POINTS} max. Everyone starts level.</p>
      </section>
      {teams.map((t) => (
        <section key={t.id}>
          <p className="hole">{t.name}</p>
          <ul className="panel cup-people">
            <li className="cup-person head"><span /><span className="cup-person-name">Golfer</span><span className="cup-person-hcp">Hcp</span><span className="cup-person-score">Score</span></li>
            {t.members.map((g) => <Person key={g.id} g={g} captain={isCaptain(g)} right={<span className="cup-person-score">—</span>} />)}
            <li className="cup-person total"><span /><span className="cup-person-name">Team points</span><span /><span className="cup-person-score"><b>{t.points}</b></span></li>
          </ul>
        </section>
      ))}
      {undrafted.length > 0 && (
        <section>
          <p className="hole">Still to be drafted</p>
          <ul className="panel cup-people">{undrafted.sort(byHcp).map((g) => <Person key={g.id} g={g} />)}</ul>
        </section>
      )}
      {scoreNote}
    </>
  );
}
