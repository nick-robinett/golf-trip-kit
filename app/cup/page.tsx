"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import CupTeams from "@/components/CupTeams";
import CupScores from "@/components/CupScores";
import CupPulse from "@/components/CupPulse";
import Backdrop from "@/components/Backdrop";
import { Badge } from "@/components/Brand";
import TabBar from "@/components/TabBar";
import HelpButton from "@/components/HelpButton";
import MeButton from "@/components/MeButton";
import { useSettings } from "@/components/Settings";
import { cupNumbers, dayName, titleRoundId } from "@/lib/settings";
import type { Round } from "@/lib/cup";
import { PLAYS, playOf } from "@/lib/formats";

// The two competitions, as pills: Team points (the Cup, trophy icon) and the individual 54-hole title (medal icon).
function TrophyIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4.5 2.5h7v3a3.5 3.5 0 0 1-7 0z" fill="currentColor" />
      <path d="M4.5 3.5H3a1.6 1.6 0 0 0 1.7 2.6M11.5 3.5H13a1.6 1.6 0 0 1-1.7 2.6" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M7.2 9h1.6v2.5H7.2zM5.5 11.5h5v2h-5z" fill="currentColor" />
    </svg>
  );
}
function MedalIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M5 1.5h2l1 3-1.6.8zM11 1.5H9L8 4.5l1.6.8z" fill="currentColor" opacity="0.7" />
      <circle cx="8" cy="10" r="4.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="8" cy="10" r="1.6" fill="currentColor" />
    </svg>
  );
}
function CountPills({ r }: { r: Round }) {
  const { rounds } = useSettings();
  if (!r.counts.length) return null;
  const INDIVIDUAL_HOLES = cupNumbers(rounds).individualHoles;
  return (
    <span className="cup-pills">
      {r.counts.includes("team") && <span className="cup-pill team"><TrophyIcon />Team points</span>}
      {r.counts.includes("individual") && <span className="cup-pill solo"><MedalIcon />{INDIVIDUAL_HOLES}-hole title</span>}
    </span>
  );
}

// One round as a tappable row: the essentials up front, the details one tap away.
function RoundRow({ r, titleId }: { r: Round; titleId: string | null }) {
  const { site } = useSettings();
  return (
    <li className={r.id === titleId ? "cup-row title-round" : "cup-row"}>
      <details>
        <summary>
          <span className="cup-row-when"><b>{r.holes}</b>holes</span>
          <span className="cup-row-main">
            <span className="cup-row-time">{r.when}</span>
            <b>{r.title}</b>
            <span className="cup-row-format">{r.format}</span>
            <CountPills r={r} />
          </span>
          {r.points[0] > 0
            ? <span className="cup-badge pts" aria-label={`Team points: 1st ${r.points[0]}, 2nd ${r.points[1]}, 3rd ${r.points[2]}`}><b>{r.points.join("·")}</b><small>pts</small></span>
            : <span className="cup-badge fun">Fun</span>}
        </summary>
        <dl className="cup-facts">
          <div><dt>Course</dt><dd><b>{r.course}</b> · {r.courseNote}</dd></div>
          <div><dt>Groups</dt><dd>{r.groups}</dd></div>
          <div><dt>Handicap</dt><dd>{r.allowance}</dd></div>
          {r.teamScore && <div><dt>Team score</dt><dd>{r.teamScore}</dd></div>}
          {r.points[0] > 0 && <div><dt>Team points</dt><dd>1st place {r.points[0]} · 2nd {r.points[1]} · 3rd {r.points[2]}</dd></div>}
          <div><dt>Counts for</dt><dd>{r.counts.length ? <CountPills r={r} /> : `No points toward ${site.cup}. Anything else is decided on site.`}</dd></div>
        </dl>
      </details>
    </li>
  );
}

// Four views, like the Area map's chips: the Schedule (how the weekend plays), How to win (points, flights,
// the trophy and the fine print), the Teams and the Scores.
const VIEWS = [{ id: "schedule", label: "Schedule" }, { id: "win", label: "How to win" }, { id: "teams", label: "Teams" }, { id: "scores", label: "Scores" }] as const;
type View = (typeof VIEWS)[number]["id"];

// The tournament tab: how the weekend's two championships play out, and who's on whose team.
export default function CupPage() {
  const [view, setView] = useState<View>("schedule");
  const { site: SITE, rounds: ROUNDS, flights: FLIGHTS, draw: DRAW, scheduled } = useSettings();
  const { totalHoles: TOTAL_HOLES, individualHoles: INDIVIDUAL_HOLES, maxPoints: MAX_POINTS, pointRounds: POINT_ROUNDS, places: PLACES } = cupNumbers(ROUNDS);
  const titleId = titleRoundId(ROUNDS);
  // The weekend in one line, from the schedule: when teams are drawn and which days play for points.
  const pointDays = [...new Set(ROUNDS.filter((r) => r.points[0] > 0).map((r) => dayName(r.day)))];
  const list = (xs: string[]) => xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
  const LEDE = pointDays.length
    ? `Teams are drawn ${dayName(DRAW.day)}. Play for the trophy ${list(pointDays)}.`
    : "Every round, the formats and who's playing where.";
  const playsUsed = [...new Set(ROUNDS.filter((r) => r.points[0] > 0).map((r) => playOf(r)))];
  const lastPoints = [...ROUNDS].reverse().find((r) => r.points[0] > 0);
  const titleRound = ROUNDS.find((r) => r.id === titleId);
  // Trip days in order: every day that has a round, plus the draw's day.
  const DAYS = [...new Set([...ROUNDS.map((r) => r.day), DRAW.day])]
    .sort((a, b) => ROUNDS.findIndex((r) => r.day === a) - ROUNDS.findIndex((r) => r.day === b))
    .map((day) => ({ day, label: dayName(day), date: "" }));
  // /cup?view=teams or /cup?view=scores opens straight to that view.
  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get("view");
    if (v === "win" || v === "teams" || v === "scores") setView(v);
  }, []);
  const pick = (v: View) => {
    setView(v);
    window.history.replaceState(null, "", v === "schedule" ? "/cup" : `/cup?view=${v}`);
  };
  return (
    <>
      <Backdrop photo="tee" only deep />
      <header className="wrap gb-head">
        <div className="brand-lockup">
          <Link href="/" className="logo-link" aria-label={`${SITE.name} home`}><Badge size={44} /></Link>
          <p className="eyebrow">{SITE.name} · {SITE.year}</p>
          <HelpButton />
          <MeButton />
        </div>
        <h1 className="gb-title">The <em>Cup</em></h1>
        <p className="lede">{scheduled ? LEDE : "The rounds, the formats and the teams show up here once the schedule is planned."}</p>
        {!scheduled ? null : view === "teams" || view === "scores" ? <CupPulse /> : <div className="stats panel cup-stats" style={{ ["--cells" as string]: 3 }}>
          <div className="stat"><b>{TOTAL_HOLES}</b><span>Holes</span></div>
          <div className="stat"><b>{POINT_ROUNDS}</b><span>Points rounds</span></div>
          <div className="stat"><b>1</b><span>Trophy</span></div>
        </div>}
      </header>

      <main className="wrap cup-main">
        {!scheduled ? (
          <div className="panel setup-banner">
            <p><b>No schedule yet.</b> The organizer picks the days and formats in setup.</p>
            <Link className="btn small" href="/setup?step=schedule">Plan it</Link>
          </div>
        ) : <>
        <div className="chips cup-chips" role="tablist" aria-label="The Cup">
          {VIEWS.map((v) => (
            <button key={v.id} role="tab" aria-selected={view === v.id} className={view === v.id ? "chip on" : "chip"} onClick={() => pick(v.id)}>
              {v.label}
            </button>
          ))}
        </div>
        {view === "teams" ? <CupTeams /> : view === "scores" ? <CupScores /> : view === "win" ? <>
        <section>
          <p className="hole">Hole 1</p>
          <h2>How to win</h2>
          <div className="cup-titles">
            <article className="panel cup-title team">
              <p className="cup-kicker"><span className="cup-pill team"><TrophyIcon />Team points</span> the Cup</p>
              <h3>Most points wins</h3>
              <p className="cup-podium-label">Every round, each team earns points by where it finishes:</p>
              <ol className="cup-podium">
                {PLACES.map((p, i) => (
                  <li key={i}><span>{["1st place", "2nd place", "3rd place"][i]}</span><b>{p}</b><em>points</em></li>
                ))}
              </ol>
              <p className="cup-small">{POINT_ROUNDS} rounds pay points, so a team that wins them all gets {MAX_POINTS}. Same teams all trip.</p>
            </article>
            <article className="panel cup-title">
              <p className="cup-kicker"><span className="cup-pill solo"><MedalIcon />{INDIVIDUAL_HOLES}-hole title</span> individual</p>
              <h3>Low net in your flight</h3>
              <ul className="cup-flights">
                {FLIGHTS.map((f) => (
                  <li key={f.id}><b>{f.id}</b><span>{f.who}</span></li>
                ))}
              </ul>
              <p className="cup-small">Flights are set by net totals before {titleRound ? <>{titleRound.title.toLowerCase()} ({dayName(titleRound.day)})</> : "the last individual round"}, when your flight plays as one group, so you finish alongside the people you&apos;re chasing.</p>
            </article>
          </div>
        </section>

        <section>
          <p className="hole">Hole 2</p>
          <h2>The trophy</h2>
          <article className="panel cup-trophy">
            <svg className="cup-trophy-art" viewBox="0 0 64 64" aria-hidden="true">
              <path d="M20 10h24v12a12 12 0 0 1-24 0z" fill="var(--accent)" />
              <path d="M20 14h-6a6 6 0 0 0 6 10M44 14h6a6 6 0 0 1-6 10" fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" />
              <path d="M29 34h6v8h-6z" fill="var(--accent)" />
              <path d="M22 44h20v6H22z" fill="var(--accent)" />
              <path d="M18 50h28v5H18z" fill="#6b4a2b" />
            </svg>
            <h3>{SITE.cup}</h3>
            <p>One traveling trophy, engraved with the winning team, the year and all four names.</p>
            <ol className="cup-steps">
              <li><b>Win it</b><span>Crowned {lastPoints ? `${dayName(lastPoints.day)} night` : "on the last night"}. The winning team takes it home.</span></li>
              <li><b>Bring it back</b><span>The winners bring it to next year&apos;s trip to defend it.</span></li>
            </ol>
            <p className="cup-also"><b>Also up for grabs:</b> A, B and C flight champions, plus low gross and low net over {INDIVIDUAL_HOLES} holes.</p>
          </article>
        </section>

        <section>
          <p className="hole">Hole 3</p>
          <h2>The fine print</h2>
          <div className="panel cup-print">
            <details>
              <summary>Handicaps</summary>
              <ul>
                <li>Your index becomes a course handicap for each course.</li>
                <li>Your full course handicap counts in every round you keep your own card.</li>
                {playsUsed.includes("scramble") && <li>Scrambles use no handicap. The team score is the score; asking for 3 drives from each player keeps it fair.</li>}
                <li>Flights are set by net total before the flights round: the top third are A, the next third B, the rest C.</li>
                <li>Indexes are self-reported for now.</li>
              </ul>
            </details>
            <details>
              <summary>Ties</summary>
              <ul>
                <li><b>In a round:</b> tied teams split the points for those places.</li>
                <li><b>For the Cup:</b> the better score in the last points round wins. Still tied? Chip-off, one ball each.</li>
                <li><b>Individual and flights:</b> lower net in the last round, then the back 9, last 6, last 3, last hole.</li>
              </ul>
            </details>
            <details>
              <summary>Scoring</summary>
              <ul>
                <li>One phone per group keeps the card, hole by hole. Anyone in the group can fix a score.</li>
                <li>Everyone holes out in the stroke-play rounds, best ball included.</li>
                <li>When you start a round on the Scores tab, pick which round it is. Team points update live from every group&apos;s card.</li>
                {playsUsed.map((p) => <li key={p}><b>{PLAYS[p].label}:</b> {PLAYS[p].teamScore}</li>)}
              </ul>
            </details>
          </div>
        </section>
        </> : <>
        <section>
          <p className="hole">Hole 1</p>
          <h2>The schedule</h2>
          {DAYS.map((d) => (
            <div key={d.day} className="cup-dayblock">
              <p className="cup-dayhead"><b>{d.label}</b> {d.date}</p>
              <ul className="cup-list panel">
                {ROUNDS.filter((r) => r.day === d.day).map((r) => <RoundRow key={r.id} r={r} titleId={titleId} />)}
                {d.day === DRAW.day && (
                  <li className="cup-row draw">
                    <div className="cup-draw-row">
                      <span className="cup-row-when draw-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24"><path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z" fill="currentColor" /></svg>
                      </span>
                      <span className="cup-row-main">
                        <span className="cup-row-time">{DRAW.when}</span>
                        <b>{DRAW.title}</b>
                        <span className="cup-row-format">{DRAW.note}</span>
                      </span>
                    </div>
                  </li>
                )}
              </ul>
            </div>
          ))}
          <p className="gb-note">Tap a round for the course and who you&apos;re playing with. Courses are to be confirmed once tee times are&nbsp;booked.</p>
        </section>

        </>}
        </>}
      </main>

      <footer className="wrap">
        <p className="signoff">{SITE.name} · Est. {SITE.year}</p>
      </footer>
      <TabBar />
    </>
  );
}
