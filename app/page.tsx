"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Backdrop, { Flag, FlagHole } from "@/components/Backdrop";
import Gate from "@/components/Gate";
import TabBar from "@/components/TabBar";
import HelpButton from "@/components/HelpButton";
import MeButton from "@/components/MeButton";
import RoadToTee from "@/components/RoadToTee";
import NextStep from "@/components/NextStep";
import CostCard from "@/components/CostCard";
import SuggestionBox from "@/components/SuggestionBox";
import { adoptOrganizerToken } from "@/lib/viewer";
import { Badge } from "@/components/Brand";
import { useSettings } from "@/components/Settings";
import { itinerary, tripSpan } from "@/lib/settings";
import { supabase } from "@/lib/supabase";
import {
  TRIP_SLUG, type Board, type Golfer, type Me,
  daysUntil, shortDate, getPasscode, getToken, initials, leaders, rankWindows, shortName, splitName, setPasscode, setToken, windowDays, windowLabel,
} from "@/lib/board";

const STATE_LABEL = { in: "In", maybe: "Maybe", invited: "Invited", out: "Can't make it" } as const;
const ORDER = { in: 0, maybe: 1, invited: 2, out: 3 } as const;

export default function Home() {
  const settings = useSettings();
  const { site: SITE, ORGANIZER } = settings;
  // The day-by-day plan only once setup has saved the rounds; a new site doesn't guess the days.
  const plan = settings.scheduled ? itinerary(settings) : [];
  const span = tripSpan(settings);
  const [board, setBoard] = useState<Board | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [failed, setFailed] = useState(false);
  const [isOrganizer, setIsOrganizer] = useState(false);

  // If this device is signed in as the organizer, the footer link says "Trip desk" instead of "Organizer sign-in".
  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return;
      const { data: admin } = await supabase.rpc("is_admin");
      setIsOrganizer(admin === true);
    });
  }, []);
  const [gated, setGated] = useState(false);
  const [copied, setCopied] = useState(false);

  // Returns false when the trip is behind a passcode this device does not have yet.
  const load = useCallback(async (): Promise<boolean> => {
    const passcode = getPasscode();
    const { data, error } = await supabase.rpc("get_board", { p_slug: TRIP_SLUG, p_passcode: passcode });
    if (error || !data) {
      setFailed(true);
      return true;
    }
    setFailed(false);
    if ((data as { locked?: boolean }).locked) {
      setGated(true);
      setBoard(null);
      return false;
    }
    setGated(false);
    setBoard(data as Board);
    // The signed-in organizer is a golfer too: this picks up their own spot so they can post and upvote.
    await adoptOrganizerToken();
    const token = getToken();
    if (token) {
      const mine = await supabase.rpc("get_me", { p_slug: TRIP_SLUG, p_token: token, p_passcode: passcode });
      setMe((mine.data as Me) ?? null);
    }
    return true;
  }, []);

  useEffect(() => {
    // A personal invite link carries the golfer's token; keep it and tidy the address bar.
    const invite = new URLSearchParams(window.location.search).get("g");
    if (invite) {
      setToken(invite);
      window.history.replaceState(null, "", window.location.pathname);
    }
    load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 10000);
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  if (gated) {
    return (
      <Gate
        onEnter={async (code) => {
          setPasscode(code);
          return load();
        }}
      />
    );
  }

  if (!board) {
    return (
      <>
        <Backdrop photo="scene" only />
        <div className="loading">{failed ? "Couldn't load the trip. Check your connection." : "Setting the table…"}</div>
      </>
    );
  }

  const { trip, golfers } = board;
  const ranked = rankWindows(board);
  const leader = ranked.length && ranked[0].yes > 0 ? ranked[0] : null;
  // Shown in calendar order so the dates read like a timeline; the leader is flagged where it sits.
  const leadIds = leaders(ranked);
  const tied = leadIds.size > 1;
  const byDate = [...ranked].sort((a, b) => a.window.start_date.localeCompare(b.window.start_date));
  const locked = board.windows.find((w) => w.id === trip.locked_window_id) ?? null;
  const inCount = golfers.filter((g) => g.status === "in").length;
  const active = golfers.filter((g) => g.status !== "out").length;
  const open = Math.max(trip.max_golfers - active, 0);
  const answered = me && me.status !== "invited";
  const sorted = [...golfers].sort((a, b) => ORDER[a.status] - ORDER[b.status]);

  const lockedRow = locked ? ranked.find((r) => r.window.id === locked.id) ?? null : null;
  // Every date in calendar order. Once a date is locked it carries the flag; before that, the leader does.
  const dateRows = (
    <>
      <div className="board">
        {byDate.map((r) => {
          const lead = locked ? r.window.id === locked.id : leadIds.has(r.window.id);
          const tag = locked ? "The date" : tied ? "Tied for the lead" : "Current leader";
          return (
            <article key={r.window.id} className={lead ? "row panel lead" : "row panel"}>
              <div className="row-top">
                <div>
                  {lead && <p className="lead-tag"><Flag />{tag}</p>}
                  <div className="date-name">{windowLabel(r.window)}</div>
                  <div className="date-sub">{windowDays(r.window)}</div>
                </div>
                <div className="count"><b>{r.yes}</b><span>can go</span></div>
              </div>
              <div
                className="balls"
                role="img"
                aria-label={`${r.yes} can go, ${r.maybe} maybe, ${r.no} can't`}
                style={{ ["--n" as string]: r.marks.length }}
              >
                {r.marks.map((m, k) => <i key={k} className={m ?? ""} />)}
              </div>
            </article>
          );
        })}
      </div>
      <div className="legend">
        <span><i className="yes" />Can go</span>
        <span><i className="maybe" />Maybe</span>
        <span><i className="no" />Can&apos;t</span>
        <span><i />No answer yet</span>
      </div>
    </>
  );

  const comma = trip.name.lastIndexOf(",");
  const head = comma > 0 ? trip.name.slice(0, comma + 1) : trip.name;
  const tail = comma > 0 ? trip.name.slice(comma + 1).trim() : "";
  const days = locked ? daysUntil(locked.start_date) : 0;
  // "3 spots open" copies the trip link so anyone can recruit a friend in one tap.
  const inviteCopy = async () => {
    try { await navigator.clipboard.writeText(window.location.origin); } catch { window.prompt("Copy the trip link", window.location.origin); return; }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };

  // Sections are numbered as holes, in order, skipping any that aren't shown.
  const showBoard = !!locked || ranked.length > 0;
  const showPlan = !!locked && plan.length > 0;
  const holeOf = { board: 1, field: showBoard ? 2 : 1 } as const;
  const planHole = holeOf.field + 1;
  const ideasHole = holeOf.field + (showPlan ? 2 : 1);

  return (
    <>
      <Backdrop photo="scene" only />

      <header className={locked ? "hero wrap compact" : "hero wrap"}>
        <div className="brand-lockup rise">
          <Link href="/" className="logo-link" aria-label={`${SITE.name} home`}><Badge size={44} /></Link>
          <p className="eyebrow">{trip.tagline}</p>
          <HelpButton />
          <MeButton />
        </div>
        <h1 className="rise d1">{tail ? <>{head.replace(/,$/, "")}<span className="h1-tail">, <em>{tail}</em></span></> : head}</h1>
        {locked ? (
          null
        ) : (
          (span || settings.saved) && <p className="lede rise d1">{span ? `A golf trip, ${span}.` : `A golf trip to ${SITE.place}.`}</p>
        )}
        {!locked && plan.length > 0 && <ul className="itinerary rise d1">
          {plan.map((d, i) => (
            <li key={d.day} data-golfer-row={i === 0 ? true : undefined}>{i === 0 ? <FlagHole /> : <Flag />}<span><b>{d.label}:</b> {d.text}</span></li>
          ))}
        </ul>}

        {locked ? (
          <div className="stats panel rise d2" style={{ ["--cells" as string]: me && me.status !== "out" ? 3 : !me && !isOrganizer && open > 0 ? 3 : 2 }}>
            <div className="locked-row">
              <span><Flag />Locked in</span>
              <b>{windowLabel(locked)}</b>
              <small>{windowDays(locked)}, {locked.start_date.slice(0, 4)}</small>
            </div>
            <div className="stat">
              <b>{active}<small>/{trip.max_golfers}</small></b>
              <span>In the field</span>
              {open > 0 ? (
                <button type="button" className="stat-sub go" onClick={inviteCopy} aria-label={`${open} spots open. Copy the trip link`}>
                  {copied ? "Link copied" : `${open} ${open === 1 ? "spot" : "spots"} open`}
                </button>
              ) : (
                <em className="stat-sub go">Field full ✓</em>
              )}
            </div>
            <div className="stat">
              <b>{Math.abs(days)}</b>
              <span>{days >= 0 ? "Days to go" : "Days ago"}</span>
              <em className="stat-sub">{shortDate(locked.start_date)}</em>
            </div>
            {me && me.status !== "out" ? (() => {
              // Your part is just your answer for the date; tap to change it.
              const answer = me.answers?.[locked.id];
              const isIn = answer === "yes";
              const needsShare = isIn && !me.share_confirmed_at && (trip.cost_lines ?? []).length > 0;
              return (
                <Link href={needsShare ? "#your-part" : "/welcome"} className={isIn && !needsShare ? "stat part set" : "stat part"}>
                  <b>{needsShare ? "In" : isIn ? "In ✓" : answer === "no" ? "Out" : "Maybe"}</b>
                  <span>Your part</span>
                  <em className="stat-sub">{needsShare ? "Send deposit" : isIn ? "Change" : "Lock in"}</em>
                </Link>
              );
            })() : !me && !isOrganizer && open > 0 ? (
              <Link href="/welcome" className="stat part">
                <b>Join</b>
                <span>Your part</span>
                <em className="stat-sub">Claim a spot</em>
              </Link>
            ) : null}
          </div>
        ) : (
        <div className="card two panel rise d2">
          <div className="cell"><span>In the field</span><b>{inCount} of {trip.max_golfers}</b></div>
          {locked ? (
            <div className="cell wide"><span>Locked in</span><b>{windowLabel(locked)}</b></div>
          ) : (
            <div className="cell wide"><span>Leader</span><b>{leader ? windowLabel(leader.window) : "Wide open"}</b></div>
          )}
        </div>
        )}

        {/* Once the date is locked and you've answered there's no button here, so no empty gap either. */}
        {!settings.saved ? (
          // A brand-new site: until the organizer saves their setup, this is the first thing on the page
          // (instead of a Join button nobody should tap yet).
          <div className="panel setup-banner rise d3">
            <p><b>New site.</b> Running this trip? Set it up first, then invite the group.</p>
            <Link className="btn small" href="/setup">Set it up</Link>
          </div>
        ) : !(answered && locked) && <div className="hero-cta rise d3">
          {answered ? (
            <Link className="btn ghost" href="/welcome">Change my answers</Link>
          ) : me ? (
            <Link className="btn" href="/welcome">Answer your invite, {splitName(me.name).first}</Link>
          ) : open > 0 ? (
            <Link className="btn" href="/welcome">Join the trip</Link>
          ) : (
            <span className="note">The field is full.</span>
          )}
        </div>}
      </header>

      <main className="wrap">
        {/* Above the fold on a phone: the trip details (header), Road to the first tee, then the organizer's announcement. */}
        {locked && (
          <div id="road">
            <RoadToTee board={board} lockedLabel={windowLabel(locked)} />
          </div>
        )}
        {trip.announcement && (
          <div className="announce panel" role="status">
            <p className="eyebrow"><Flag />From {ORGANIZER}{trip.announcement_at ? ` · ${new Date(trip.announcement_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : ""}</p>
            <p className="announce-text">{trip.announcement}</p>
          </div>
        )}
        <NextStep board={board} me={me} onChange={load} />

        {/* No dates yet (a new site): nothing to rank, so no leaderboard until the organizer adds some. */}
        {(locked || ranked.length > 0) && <section>
          <p className="hole">Hole 1</p>
          {locked ? (
            <>
              <h2>The details</h2>
              <CostCard board={board} />
              {ranked.length > 1 && (
                <details className="all-dates">
                  <summary>
                    <span className="when-closed">See all {ranked.length} dates we looked at</span>
                    <span className="when-open">Hide the other dates</span>
                  </summary>
                  {dateRows}
                </details>
              )}
            </>
          ) : (
            <>
              <h2>The leaderboard</h2>
              {leader && <p className="board-note">In date order. The flag marks the dates most of us can make.</p>}
              {dateRows}
            </>
          )}
        </section>}

        <section>
          <p className="hole">Hole {holeOf.field}</p>
          <h2>The field</h2>
          <div className="field compact">
            {sorted.map((g: Golfer) => {
              const mine = me?.id === g.id;
              return (
                <Link key={g.id} href={mine ? "/profile" : `/profile?g=${g.id}`} className={`golfer ${g.status}${mine ? " me" : ""}`}
                  aria-label={mine ? "You. Open my profile" : `${shortName(g.name)}, ${STATE_LABEL[g.status]}. Open profile`}>
                  <span className="ball">{initials(g.name)}</span>
                  <span className="name">{mine ? "You" : shortName(g.name)}</span>
                  {g.status !== "in" && <span className="state">{STATE_LABEL[g.status]}</span>}
                </Link>
              );
            })}
            {Array.from({ length: open }, (_, i) => (
              <span key={`open-${i}`} className="golfer open" aria-hidden={i > 0}>
                <span className="ball">+</span>
                <span className="name">{i === 0 ? `${open} open` : "Open"}</span>
              </span>
            ))}
          </div>
          <p className="field-hint">Tap a golfer to see their profile.</p>
        </section>

        {locked && plan.length > 0 && (
          <section>
            <p className="hole">Hole {planHole}</p>
            <h2>The plan</h2>
            <ul className="itinerary plan">
              {plan.map((d, i) => (
                <li key={d.day} data-golfer-row={i === 0 ? true : undefined}>{i === 0 ? <FlagHole /> : <Flag />}<span><b>{d.label}:</b> {d.text}</span></li>
              ))}
            </ul>
            <Link href="/cup" className="plan-more">See The Cup tab for courses, points and the trophy →</Link>
          </section>
        )}

        {/* Everyone can read the suggestions; golfers on the trip (recognised on this device) can post and upvote. */}
        <SuggestionBox hole={ideasHole} canPost={!!me && (me.status === "in" || me.status === "maybe")} />
      </main>

      <footer className="wrap">
        <p className="signoff">{SITE.name} · Est. {SITE.year}</p>
        <p className="organizer"><Link href="/admin">{isOrganizer ? "Trip desk" : "Organizer sign-in"}</Link></p>
      </footer>
      <TabBar />
    </>
  );
}
