"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { TRIP_SLUG, getPasscode, getToken, initials } from "@/lib/board";
import { loadViewer } from "@/lib/viewer";
import { SCORES_CHANGED } from "@/components/CupPulse";
import type { Course } from "@/lib/courses";
import { useSettings } from "@/components/Settings";
import { courseIn, dayName } from "@/lib/settings";
import { courseHandicap, scoreKind, strokesOn, toParText, totals, type Score } from "@/lib/scoring";

// The Cup's Scores view: a simple, on-brand take on a scoring app.
//  - Rounds: every round on the trip, with who's playing and how far along.
//  - Start a round: pick the course, the golfers and each one's tee.
//  - A round: hole by hole (strokes and putts required; fairway, green in regulation and penalties optional)
//    or the whole card. Anyone can enter or fix anyone's score; every change lands in the activity log.

type Player = { golfer_id: string; name: string; tee: string; handicap_index: number | null; has_ghin: boolean };
type RoundFull = { id: string; name: string; course_id: string; players: Player[]; scores: Score[] };
type RoundRow = { id: string; name: string; course_id: string; created_at: string; players: { golfer_id: string; name: string; tee: string; holes: number; strokes: number }[] };
type CupGolfer = { id: string; name: string; status: string; handicap_index: number | null };

// Which golfer this device is: the invite-link golfer, or the signed-in organizer's linked golfer.
async function myGolferId(): Promise<string | null> {
  const v = await loadViewer();
  return v.kind === "golfer" ? v.me.id : v.kind === "organizer" ? v.me?.id ?? null : null;
}

const rpc = (fn: string, args: Record<string, unknown>) =>
  supabase.rpc(fn, { p_slug: TRIP_SLUG, p_passcode: getPasscode(), ...args });

function Stepper({ label, value, placeholder, min, max, onChange }: { label: string; value: number | null; placeholder: number; min: number; max: number; onChange: (v: number) => void }) {
  const set = (v: number) => onChange(Math.max(min, Math.min(max, v)));
  return (
    <div className="sc-step">
      <span className="sc-step-label">{label}</span>
      <div className="sc-step-row">
        <button type="button" aria-label={`${label} down`} onClick={() => set((value ?? placeholder) - (value === null ? 0 : 1))}>−</button>
        <button type="button" className={value === null ? "sc-step-val empty" : "sc-step-val"} aria-label={`${label}: ${value ?? "not set"}. Tap to set ${placeholder}`}
          onClick={() => value === null && set(placeholder)}>{value ?? placeholder}</button>
        <button type="button" aria-label={`${label} up`} onClick={() => set((value ?? placeholder) + (value === null ? 0 : 1))}>+</button>
      </div>
    </div>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean | null; onChange: (v: boolean | null) => void }) {
  return (
    <div className="sc-toggle">
      <span className="sc-step-label">{label}</span>
      <div className="sc-toggle-row">
        <button type="button" className={value === true ? "on yes" : ""} onClick={() => onChange(value === true ? null : true)}>Yes</button>
        <button type="button" className={value === false ? "on no" : ""} onClick={() => onChange(value === false ? null : false)}>No</button>
      </div>
    </div>
  );
}

// Big, glove-friendly choice buttons: one tap sets the value.
function Choices<T extends string | number | boolean>({ label, value, options, onPick, cols }: {
  label: string; value: T | null | undefined; options: { v: T; text: string; sub?: string }[]; onPick: (v: T | null) => void; cols?: number;
}) {
  return (
    <div className="sc-choices">
      <span className="sc-step-label">{label}</span>
      <div className="sc-choice-grid" style={cols ? { gridTemplateColumns: `repeat(${cols}, 1fr)` } : undefined}>
        {options.map((o) => (
          <button key={String(o.v)} type="button" className={value === o.v ? "on" : ""} aria-pressed={value === o.v}
            onClick={() => onPick(value === o.v ? null : o.v)}>
            <b>{o.text}</b>{o.sub && <small>{o.sub}</small>}
          </button>
        ))}
      </div>
    </div>
  );
}

// One block per number: huge − and + either side of the value. The value shows the default faded until
// it's set (tap it to accept), and it goes as high as a blow-up hole needs.
function BigStepper({ label, value, placeholder, min, max, word, onChange }: {
  label: string; value: number | null; placeholder: number; min: number; max: number; word?: string; onChange: (v: number) => void;
}) {
  const shown = value ?? placeholder;
  const set = (v: number) => onChange(Math.max(min, Math.min(max, v)));
  return (
    <div className="sc-big">
      <span className="sc-step-label">{label}</span>
      <div className="sc-big-row">
        <button type="button" aria-label={`${label} down`} onClick={() => set(value === null ? placeholder : shown - 1)} disabled={value !== null && shown <= min}>−</button>
        <button type="button" className={value === null ? "sc-big-val empty" : "sc-big-val"} onClick={() => value === null && set(placeholder)}
          aria-label={value === null ? `${label} not set. Tap to set ${placeholder}` : `${label} ${value}`}>
          <b>{shown}</b>{word && <small>{value === null ? "tap to set" : word}</small>}
        </button>
        <button type="button" aria-label={`${label} up`} onClick={() => set(value === null ? placeholder : shown + 1)} disabled={value !== null && shown >= max}>+</button>
      </div>
    </div>
  );
}

// A compact row of quick picks for the optional stats: label on the left, big buttons on the right.
function QuickRow<T extends string | number | boolean>({ label, value, options, onPick }: {
  label: string; value: T | null | undefined; options: { v: T; text: string }[]; onPick: (v: T | null) => void;
}) {
  return (
    <div className="sc-quick">
      <span className="sc-quick-label">{label}</span>
      <div className="sc-quick-btns" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
        {options.map((o) => (
          <button key={String(o.v)} type="button" className={value === o.v ? "on" : ""} aria-pressed={value === o.v}
            onClick={() => onPick(value === o.v ? null : o.v)}>{o.text}</button>
        ))}
      </div>
    </div>
  );
}

const SCORE_WORD: Record<number, string> = { [-3]: "Albatross", [-2]: "Eagle", [-1]: "Birdie", 0: "Par", 1: "Bogey", 2: "Double", 3: "Triple" };

// ---------- One round ----------
// You see and score your own card. Scoring someone else is a deliberate switch, with a banner while you do.
function RoundView({ roundId, onBack }: { roundId: string; onBack: () => void }) {
  const [round, setRound] = useState<RoundFull | null>(null);
  const { courses } = useSettings();
  const [meId, setMeId] = useState<string | null>(null);
  const [who, setWho] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [hole, setHole] = useState(1);
  const [mode, setMode] = useState<"hole" | "card">("hole");
  const [drafts, setDrafts] = useState<Record<string, Partial<Score>>>({});
  const [status, setStatus] = useState<Record<string, string>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  // You can score once we know who you are: your invite link, or the organizer sign-in linked to your golfer.
  const canScore = !!meId;

  const load = useCallback(async () => {
    const { data } = await rpc("get_round", { p_round_id: roundId });
    if (data && !(data as { locked?: boolean }).locked) setRound(data as RoundFull);
  }, [roundId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { myGolferId().then(setMeId); }, []);

  const course = useMemo(() => (round ? courseIn(courses, round.course_id) : null), [round, courses]);
  if (!round || !course) return <div className="loading">One moment…</div>;

  // Who you're scoring: yourself if you're in the round, else whoever you pick.
  const inRound = round.players.some((p) => p.golfer_id === meId);
  const activeId = who ?? (inRound ? meId : null);
  const player = round.players.find((p) => p.golfer_id === activeId) ?? null;
  const isMe = !!player && player.golfer_id === meId;

  const h = course.holes[hole - 1];
  const key = (gid: string, n: number) => `${gid}:${n}`;
  const saved = (gid: string, n: number) => round.scores.find((s) => s.golfer_id === gid && s.hole === n) ?? null;
  const current = (gid: string, n: number): Partial<Score> => ({ ...(saved(gid, n) ?? {}), ...(drafts[key(gid, n)] ?? {}) });
  const ch = (p: Player) => courseHandicap(p.handicap_index, course.tees.find((t) => t.name === p.tee), course.par);
  const first = (name: string) => name.split(" ")[0];

  // Edit a field; save once strokes and putts are both set (a short pause so taps batch together).
  const edit = (p: Player, patch: Partial<Score>) => {
    const k = key(p.golfer_id, hole);
    const next = { ...current(p.golfer_id, hole), ...patch };
    if (next.strokes != null && next.putts != null && next.putts > next.strokes) next.putts = next.strokes;
    setDrafts((d) => ({ ...d, [k]: next }));
    if (!canScore) return;
    if (next.strokes == null || next.putts == null) { setStatus((s) => ({ ...s, [k]: next.strokes == null ? "Pick strokes to save" : "Pick putts to save" })); return; }
    setStatus((s) => ({ ...s, [k]: "Saving…" }));
    clearTimeout(timers.current[k]);
    const n = hole;
    timers.current[k] = setTimeout(async () => {
      const { error } = await rpc("save_score", {
        p_token: getToken(), p_round_id: round.id, p_golfer_id: p.golfer_id, p_hole: n,
        p_strokes: next.strokes, p_putts: next.putts, p_fairway: next.fairway ?? null, p_gir: next.gir ?? null, p_penalties: next.penalties ?? null,
      });
      setStatus((s) => ({ ...s, [k]: error ? (error.message || "Didn't save. Tap again.") : "Saved ✓" }));
      if (!error) window.dispatchEvent(new Event(SCORES_CHANGED));
      if (!error) {
        setRound((r) => r && ({ ...r, scores: [...r.scores.filter((s) => !(s.golfer_id === p.golfer_id && s.hole === n)), { golfer_id: p.golfer_id, hole: n, strokes: next.strokes!, putts: next.putts!, fairway: next.fairway ?? null, gir: next.gir ?? null, penalties: next.penalties ?? null, updated_by: "you" }] }));
        setDrafts((d) => { const c = { ...d }; delete c[k]; return c; });
      }
    }, 350);
  };

  const sections = [course.holes.slice(0, 9), course.holes.slice(9, 18)];

  // Picker: who you're scoring for.
  const switcher = (
    <div className="sc-who">
      <button type="button" className="sc-who-btn" onClick={() => setPicking(!picking)} aria-expanded={picking}>
        <span className="sc-who-label">Scoring for</span>
        <b>{player ? `${player.name}${isMe ? " (you)" : ""}` : "Pick a golfer"}</b>
        <span className="sc-who-caret" aria-hidden="true">{picking ? "▴" : "▾"}</span>
      </button>
      {picking && (
        <ul className="sc-who-list">
          {round.players.map((p) => (
            <li key={p.golfer_id}>
              <button type="button" className={p.golfer_id === activeId ? "on" : ""} onClick={() => { setWho(p.golfer_id); setPicking(false); }}>
                {p.name}{p.golfer_id === meId ? " (you)" : ""}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  let body: React.ReactNode = null;
  if (mode === "hole" && player) {
    const c = current(player.golfer_id, hole);
    const k = key(player.golfer_id, hole);
    const myCh = ch(player);
    const recv = strokesOn(myCh, h.hcpMen);
    const t = totals(course, round.scores.filter((s) => s.golfer_id === player.golfer_id), myCh);
    const sv = saved(player.golfer_id, hole);
    const word = (v: number | null | undefined) => (v == null ? undefined : SCORE_WORD[v - h.par] ?? `+${v - h.par}`);
    body = (
      <>
        {!isMe && (
          <div className="sc-other">
            <span>Entering <b>{first(player.name)}&apos;s</b> score</span>
            {inRound && <button type="button" onClick={() => setWho(meId)}>Back to me</button>}
          </div>
        )}
        <div className="sc-holes" role="tablist" aria-label="Holes">
          {course.holes.map((x) => {
            const gets = strokesOn(myCh, x.hcpMen) > 0;
            const done = !!saved(player.golfer_id, x.n);
            return (
              <button key={x.n} role="tab" aria-selected={x.n === hole} aria-label={`Hole ${x.n}${gets ? ", stroke hole" : ""}${done ? ", scored" : ""}`}
                className={[x.n === hole ? "on" : done ? "done" : "", gets ? "stroke" : ""].join(" ")} onClick={() => setHole(x.n)}
                ref={x.n === hole ? (el) => { el?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" }); } : undefined}>{x.n}</button>
            );
          })}
        </div>
        <div className="sc-hole-head panel">
          <div><span>Hole</span><b>{h.n}</b></div>
          <div><span>Par</span><b>{h.par}</b></div>
          <div><span>Yds</span><b>{h.yards[player.tee] ?? "—"}</b></div>
          <div><span>Hcp</span><b>{h.hcpMen}</b></div>
        </div>
        <p className={recv > 0 ? "sc-stroke yes" : "sc-stroke"}>
          {myCh === null
            ? (isMe ? "Stroke holes show once your profile has a handicap" : `No handicap on file for ${first(player.name)}, so no stroke holes`)
            : recv > 0
              ? <><i aria-hidden="true">{"●".repeat(recv)}</i> {isMe ? "You get" : `${first(player.name)} gets`} {recv === 1 ? "a stroke" : `${recv} strokes`} here</>
              : <>No stroke on this hole · course handicap {myCh}</>}
        </p>
        <div className="sc-entry-card panel">
          <BigStepper label="Strokes" value={c.strokes ?? null} placeholder={h.par} min={1} max={15} word={word(c.strokes ?? h.par)} onChange={(v) => edit(player, { strokes: v })} />
          <BigStepper label="Putts" value={c.putts ?? null} placeholder={2} min={0} max={10} onChange={(v) => edit(player, { putts: v })} />
          <div className="sc-quicks">
            <span className="sc-step-label">Quick stats · optional</span>
            {h.par > 3 && <QuickRow label="Fairway" value={c.fairway ?? null} options={[{ v: true, text: "Hit" }, { v: false, text: "Missed" }]} onPick={(v) => edit(player, { fairway: v })} />}
            <QuickRow label="Green in reg" value={c.gir ?? null} options={[{ v: true, text: "Yes" }, { v: false, text: "No" }]} onPick={(v) => edit(player, { gir: v })} />
            <QuickRow label="Penalties" value={c.penalties ?? null} options={[0, 1, 2, 3].map((v) => ({ v, text: v === 3 ? "3+" : String(v) }))} onPick={(v) => edit(player, { penalties: v })} />
          </div>
          <p className="sc-status">{status[k] ?? (sv ? `Saved${sv.updated_by && sv.updated_by !== "you" ? ` by ${sv.updated_by}` : ""} ✓` : "Set strokes and putts to save")}</p>
        </div>
        <div className="sc-total-bar">
          <span>{isMe ? "Your round" : `${first(player.name)}'s round`}</span>
          <b>{t.thru ? `${toParText(t.toPar)} thru ${t.thru}` : "Not started"}</b>
          {t.thru > 0 && myCh !== null && <small>net {toParText(t.netToPar)}</small>}
        </div>
        <div className="sc-nav big">
          <button type="button" className="btn ghost" disabled={hole === 1} onClick={() => setHole(hole - 1)}>‹ {hole > 1 ? hole - 1 : ""}</button>
          <button type="button" className="btn" disabled={hole === course.holes.length} onClick={() => setHole(hole + 1)}>Next hole {hole < course.holes.length ? hole + 1 : ""} ›</button>
        </div>
        {!canScore && <p className="gb-note">We don&apos;t know which golfer you are on this device, so scores are view-only. Open your own invite link, or as organizer tap &ldquo;This is me&rdquo; on your profile.</p>}
      </>
    );
  } else if (mode === "hole") {
    body = <p className="gb-note">You&apos;re not in this round. Pick a golfer above to follow or fix their card.</p>;
  } else {
    body = (
      <div className="sc-card-wrap">
        {sections.map((sec, si) => (
          <div key={si} className="sc-card panel">
            <table>
              <thead>
                <tr><th>Hole</th>{sec.map((x) => <th key={x.n}>{x.n}</th>)}<th>{si ? "In" : "Out"}</th></tr>
                <tr className="sc-par"><td>Par</td>{sec.map((x) => <td key={x.n}>{x.par}</td>)}<td>{sec.reduce((a, x) => a + x.par, 0)}</td></tr>
              </thead>
              <tbody>
                {round.players.map((p) => {
                  const mine = sec.map((x) => saved(p.golfer_id, x.n));
                  const pch = ch(p);
                  return (
                    <tr key={p.golfer_id} className={p.golfer_id === meId ? "me" : ""}>
                      <th>{first(p.name)}</th>
                      {sec.map((x, i) => {
                        const s = mine[i];
                        const gets = strokesOn(pch, x.hcpMen) > 0;
                        return (
                          <td key={x.n} className={gets ? "gets" : ""}>
                            {s ? <span className={`sc-mark ${scoreKind(s.strokes, x.par)}`}>{s.strokes}</span> : <span className="sc-dash">·</span>}
                          </td>
                        );
                      })}
                      <td className="sc-sum">{mine.some(Boolean) ? mine.reduce((a, s) => a + (s?.strokes ?? 0), 0) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
        <ul className="panel sc-summary">
          {round.players.map((p) => {
            const t = totals(course, round.scores.filter((s) => s.golfer_id === p.golfer_id), ch(p));
            return (
              <li key={p.golfer_id}>
                <span className="sc-player-name">{p.name}<small>{p.tee} tees · course hcp {ch(p) ?? "—"}</small></span>
                <span><b>{t.thru ? t.gross : "—"}</b><small>gross {t.thru ? toParText(t.toPar) : ""}</small></span>
                <span><b>{t.thru ? t.net : "—"}</b><small>net {t.thru ? toParText(t.netToPar) : ""}</small></span>
                <span><b>{t.thru ? t.putts : "—"}</b><small>putts</small></span>
              </li>
            );
          })}
        </ul>
        <p className="gb-note">Circles are under par, squares over. A dot marks a hole where that golfer gets a stroke. Net uses each golfer&apos;s handicap index (capped at 20) and the rating and slope for their tee.</p>
      </div>
    );
  }

  return (
    <div className="sc-round">
      <div className="sc-top">
        <button type="button" className="sc-back" onClick={onBack} aria-label="All rounds">‹ Rounds</button>
        <div className="sc-mode" role="tablist">
          <button role="tab" aria-selected={mode === "hole"} className={mode === "hole" ? "on" : ""} onClick={() => setMode("hole")}>Hole</button>
          <button role="tab" aria-selected={mode === "card"} className={mode === "card" ? "on" : ""} onClick={() => { setMode("card"); load(); }}>Card</button>
        </div>
      </div>
      <p className="sc-course">{round.name.includes(course.name) ? round.name : `${round.name} · ${course.name}`}</p>
      {mode === "hole" && switcher}
      {body}
    </div>
  );
}

// ---------- Start a round ----------
// The golfer starting the round is the one keeping score: you're in by default, on your tee.
// Playing partners are optional and tucked away so the screen stays short.
function TeePicker({ course, value, onPick }: { course: Course; value: string; onPick: (t: string) => void }) {
  return (
    <div className="sc-tees">
      {course.tees.map((t) => (
        <button key={t.name} type="button" className={t.name === value ? "on" : ""} aria-pressed={t.name === value} onClick={() => onPick(t.name)}>
          <i style={{ background: t.color }} aria-hidden="true" />
          <span><b>{t.name}</b><small>{t.yards.toLocaleString()} yds · {t.men.rating}/{t.men.slope}</small></span>
        </button>
      ))}
    </div>
  );
}

function StartRound({ onStarted, onCancel }: { onStarted: (id: string) => void; onCancel: () => void }) {
  const [field, setField] = useState<CupGolfer[]>([]);
  const [meId, setMeId] = useState<string | null | undefined>(undefined);
  const { courses: ALL_COURSES, rounds: SCHEDULE } = useSettings();
  // Which schedule round this is (so it counts for team points), or "" for practice. Today's round first.
  const cupRounds = SCHEDULE.filter((r) => r.counts.length > 0);
  const today = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date().getDay()];
  const [cupRound, setCupRound] = useState(cupRounds.find((r) => r.day === today)?.id ?? "");
  const scheduled = cupRounds.find((r) => r.id === cupRound);
  const courseFor = (name?: string) => ALL_COURSES.find((c) => c.name.trim().toLowerCase() === (name ?? "").trim().toLowerCase())?.id;
  const [courseId, setCourseId] = useState(courseFor(scheduled?.course) ?? ALL_COURSES[0].id);
  const [myTee, setMyTee] = useState("");
  const [partners, setPartners] = useState<Record<string, string>>({});
  const [showPartners, setShowPartners] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const course: Course = courseIn(ALL_COURSES, courseId) ?? ALL_COURSES[0];
  const defaultTee = course.tees.find((t) => t.name === "White")?.name ?? course.tees[0].name;
  const teeOk = (t: string) => course.tees.some((x) => x.name === t);
  const tee = teeOk(myTee) ? myTee : defaultTee;

  useEffect(() => {
    rpc("get_cup", {}).then(({ data }) => setField(((data as { golfers?: CupGolfer[] })?.golfers ?? [])));
    myGolferId().then(setMeId);
  }, []);

  const toggle = (id: string) => setPartners((p) => { const c = { ...p }; if (id in c) delete c[id]; else c[id] = ""; return c; });
  const start = async () => {
    if (!meId) return;
    setBusy(true); setError("");
    const list = [{ golfer_id: meId, tee }, ...Object.entries(partners).map(([golfer_id, t]) => ({ golfer_id, tee: teeOk(t) ? t : defaultTee }))];
    const { data, error } = await rpc("start_round", { p_token: getToken(), p_name: scheduled ? scheduled.title : `Practice · ${course.name}`, p_course_id: course.id, p_players: list, p_cup_round: scheduled?.id ?? null });
    setBusy(false);
    if (error) { setError(error.message || "Couldn't start the round."); return; }
    window.dispatchEvent(new Event(SCORES_CHANGED));
    onStarted(data as string);
  };
  const others = field.filter((g) => g.id !== meId);
  const picked = Object.keys(partners).length;

  return (
    <div className="sc-start">
      <button type="button" className="sc-back" onClick={onCancel}>‹ Rounds</button>
      <h2>Start a round</h2>
      {cupRounds.length > 0 && <>
        <p className="profile-sub first">Which round?</p>
        <div className="sc-courses">
          {cupRounds.map((r) => (
            <button key={r.id} type="button" className={r.id === cupRound ? "on" : ""} onClick={() => { setCupRound(r.id); setCourseId(courseFor(r.course) ?? courseId); }}>
              <b>{r.title}</b><small>{dayName(r.day)} {r.when.toLowerCase()} · {r.format}</small>
            </button>
          ))}
          <button type="button" className={cupRound === "" ? "on" : ""} onClick={() => setCupRound("")}>
            <b>Practice</b><small>Doesn&apos;t count for anything</small>
          </button>
        </div>
      </>}
      <p className={cupRounds.length ? "profile-sub" : "profile-sub first"}>Course</p>
      <div className="sc-courses">
        {ALL_COURSES.map((c) => (
          <button key={c.id} type="button" className={c.id === courseId ? "on" : ""} onClick={() => setCourseId(c.id)}>
            <b>{c.name}</b><small>Par {c.par} · {c.tees.length} tees</small>
          </button>
        ))}
      </div>

      <p className="profile-sub">Your tee</p>
      <TeePicker course={course} value={tee} onPick={setMyTee} />

      <button type="button" className="sc-partners-btn" onClick={() => setShowPartners(!showPartners)} aria-expanded={showPartners}>
        <span>{picked ? `${picked} playing partner${picked === 1 ? "" : "s"}` : "Add playing partners"}</span>
        <small>optional · {showPartners ? "hide" : "they can score for themselves too"}</small>
      </button>
      {showPartners && (
        <ul className="panel sc-pick">
          {others.map((g) => {
            const on = g.id in partners;
            return (
              <li key={g.id} className={on ? "on" : ""}>
                <button type="button" className="sc-pick-name" onClick={() => toggle(g.id)} aria-pressed={on}>
                  <span className="sc-check">{on ? "✓" : ""}</span>{g.name}
                </button>
                {on && (
                  <select className="desk-select sc-pick-tee" aria-label={`Tee for ${g.name}`} value={teeOk(partners[g.id]) ? partners[g.id] : defaultTee}
                    onChange={(e) => setPartners((p) => ({ ...p, [g.id]: e.target.value }))}>
                    {course.tees.map((t) => <option key={t.name} value={t.name}>{t.name} · {t.yards}</option>)}
                  </select>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {error && <p className="error">{error}</p>}
      <div className="nav">
        <button type="button" className="btn sc-teeoff" disabled={busy || !meId} onClick={start}>{busy ? "Starting…" : `Tee off at ${course.name}`}</button>
      </div>
      {meId === null && <p className="gb-note">We don&apos;t know which golfer you are on this device yet. Open the app from your own invite link, or as organizer tap &ldquo;This is me&rdquo; on your profile.</p>}
    </div>
  );
}

// ---------- Rounds ----------
export default function CupScores() {
  const [rounds, setRounds] = useState<RoundRow[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const { courses } = useSettings();
  const load = useCallback(() => {
    rpc("get_rounds", {}).then(({ data }) => setRounds(Array.isArray(data) ? (data as RoundRow[]) : []));
  }, []);
  useEffect(() => { load(); }, [load]);

  if (open) return <RoundView roundId={open} onBack={() => { setOpen(null); load(); }} />;
  if (starting) return <StartRound onCancel={() => setStarting(false)} onStarted={(id) => { setStarting(false); setOpen(id); }} />;

  return (
    <>
      <section>
        <p className="hole">Scores</p>
        <h2>Rounds</h2>
        <p className="lede-small">Practice here with the trip's scorecards. When tee times are booked, each Cup round opens the same way.</p>
        <button type="button" className="btn" onClick={() => setStarting(true)}>Start a round</button>
      </section>
      <section>
        {rounds === null ? <div className="loading">One moment…</div> : rounds.length === 0 ? (
          <p className="gb-note">No rounds yet. Start one to try the scorecard.</p>
        ) : (
          <ul className="sc-rounds">
            {rounds.map((r) => {
              const c = courseIn(courses, r.course_id);
              const holes = c?.holes.length ?? 18;
              return (
                <li key={r.id}>
                  <button type="button" className="panel sc-round-row" onClick={() => setOpen(r.id)}>
                    <span className="sc-round-main"><b>{r.name}</b><small>{c?.name ?? r.course_id} · {new Date(r.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</small></span>
                    <span className="sc-round-players">
                      {r.players.map((p) => (
                        <span key={p.golfer_id}>{p.name.split(" ")[0]} <em>{p.holes ? `${p.strokes} thru ${p.holes}` : "—"}</em></span>
                      ))}
                    </span>
                    <span className="sc-round-go" aria-hidden="true">›</span>
                    <span className="sr-only">{holes} holes</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
