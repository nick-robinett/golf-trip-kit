"use client";

import { useState } from "react";
import { Num, StepFoot, Text, move } from "@/components/setup/parts";
import { TrashIcon } from "@/components/DeskIcons";
import { WEEKDAYS, blankRound } from "@/lib/setup";
import { dayName } from "@/lib/settings";
import type { Round } from "@/lib/cup";
import type { StepProps } from "@/components/setup/types";
import { PLAYS, TEMPLATES, planReasons, planSummary, playOf, recommendPlan, tripDays, withPlay, type PlanAsk, type Play } from "@/lib/formats";
import { ROUNDS as EXAMPLE_ROUNDS } from "@/lib/cup";

// Start from a template (a common shape of trip), adjust the answers if you like, see the plan and why,
// then start from it and edit any round.
function Planner({ courses, onUse, onCancel }: { courses: StepProps["s"]["courses"]; onUse: (r: ReturnType<typeof recommendPlan>, ask: PlanAsk) => void; onCancel?: () => void }) {
  const [tpl, setTpl] = useState(TEMPLATES[0].id);
  const [ask, setAsk] = useState<PlanAsk>(TEMPLATES[0].ask);
  const set = (p: Partial<PlanAsk>) => setAsk({ ...ask, ...p });
  const choose = (id: string) => { setTpl(id); setAsk(TEMPLATES.find((t) => t.id === id)!.ask); };
  const changed = JSON.stringify(ask) !== JSON.stringify(TEMPLATES.find((t) => t.id === tpl)?.ask);
  const plan = recommendPlan(ask, courses);
  const days = tripDays(ask.arrive, ask.leave);
  const Pick = <T extends string | number | boolean>({ value, options, onPick }: { value: T; options: [T, string][]; onPick: (v: T) => void }) => (
    <div className="plan-pick">
      {options.map(([v, label]) => (
        <button key={String(v)} type="button" className={v === value ? "on" : ""} aria-pressed={v === value} onClick={() => onPick(v)}>{label}</button>
      ))}
    </div>
  );
  const togglePlay = (p: Play) => set({ plays: ask.plays.includes(p) ? ask.plays.filter((x) => x !== p) : [...ask.plays, p] });
  return (
    <div className="panel plan">
      <h3 className="setup-sub first">Pick a starting point</h3>
      <div className="plan-tpls">
        {TEMPLATES.map((t) => (
          <button key={t.id} type="button" className={t.id === tpl ? "on" : ""} aria-pressed={t.id === tpl} onClick={() => choose(t.id)}>
            <b>{t.label}{t.id === tpl && changed ? " · adjusted" : ""}</b><small>{t.blurb}</small>
          </button>
        ))}
      </div>
      <details className="desk-details plan-adjust">
        <summary>Adjust: days, rounds, what you play for, formats</summary>
      <div className="desk-form-row">
        <label>Arrive
          <select className="desk-select" value={ask.arrive} onChange={(e) => set({ arrive: e.target.value })}>
            {WEEKDAYS.map((d) => <option key={d} value={d}>{dayName(d)}</option>)}
          </select>
        </label>
        <label>Leave
          <select className="desk-select" value={ask.leave} onChange={(e) => set({ leave: e.target.value })}>
            {WEEKDAYS.map((d) => <option key={d} value={d}>{dayName(d)}</option>)}
          </select>
        </label>
      </div>
      <p className="plan-q">Golf the night you arrive?</p>
      <Pick value={ask.arriveGolf} options={[[true, "A fun 9"], [false, "No, just arrive"]]} onPick={(v) => set({ arriveGolf: v })} />
      <p className="plan-q">Golf the day you leave?</p>
      <Pick value={ask.leaveGolf} options={[[false, "No, travel day"], [true, "One morning round"]]} onPick={(v) => set({ leaveGolf: v })} />
      <p className="plan-q">Rounds on a full day</p>
      <Pick value={ask.perDay} options={[[1, "One (18 holes)"], [2, "Two (36 holes)"]]} onPick={(v) => set({ perDay: v })} />
      <p className="plan-q">What are you playing for? <small>· pick any, or none for just fun</small></p>
      <div className="plan-pick">
        <button type="button" className={ask.team ? "on" : ""} aria-pressed={ask.team} onClick={() => set({ team: !ask.team })}>Team cup</button>
        <button type="button" className={ask.solo ? "on" : ""} aria-pressed={ask.solo} onClick={() => set({ solo: !ask.solo })}>Individual title</button>
      </div>
      <p className="plan-q">Formats <small>{ask.plays.length ? "" : "· none picked: mix it up"}</small></p>
      <div className="plan-plays">
        {(Object.keys(PLAYS) as Play[]).map((p) => (
          <button key={p} type="button" className={ask.plays.includes(p) ? "on" : ""} aria-pressed={ask.plays.includes(p)} onClick={() => togglePlay(p)}>
            <b>{PLAYS[p].label}</b><small>{PLAYS[p].short}</small>
          </button>
        ))}
      </div>
      </details>
      <div className="plan-preview">
        <p className="plan-q">Recommended: {plan.length} round{plan.length === 1 ? "" : "s"} over {days.length} day{days.length === 1 ? "" : "s"}</p>
        <ul>{planSummary(plan).map((l) => <li key={l}>{l}</li>)}</ul>
        {planReasons(ask, plan).length > 0 && <>
          <p className="plan-q">Why this plan</p>
          <ul className="plan-why">{planReasons(ask, plan).map((l) => <li key={l}>{l}</li>)}</ul>
        </>}
        <p className="setup-hint">A starting point. Next you can change any round: its format, course, time and points, or add and remove rounds.</p>
      </div>
      <div className="desk-actions">
        <button type="button" className="desk-btn solid" disabled={!plan.length} onClick={() => onUse(plan, ask)}>Start from this plan</button>
        {onCancel && <button type="button" className="desk-btn" onClick={onCancel}>Keep my rounds</button>}
      </div>
    </div>
  );
}

// Step 3: the rounds, the team draw and the flights. Team points and the individual title are worked out
// from these on The Cup tab.
export default function ScheduleStep({ s, save, next, saving, fail }: StepProps) {
  const [rounds, setRounds] = useState<Round[]>(s.rounds);
  const [draw, setDraw] = useState(s.draw);
  const [flights, setFlights] = useState(s.flights);
  const [open, setOpen] = useState<string | null>(null);
  // Still the example schedule? Lead with the planner.
  const isExample = JSON.stringify(s.rounds.map((r) => r.id)) === JSON.stringify(EXAMPLE_ROUNDS.map((r) => r.id)) && s.rounds[0]?.title === EXAMPLE_ROUNDS[0]?.title;
  const [planning, setPlanning] = useState(isExample);
  const usePlan = (plan: typeof rounds, ask: PlanAsk) => {
    setRounds(plan);
    if (ask.team) {
      const days = tripDays(ask.arrive, ask.leave);
      setDraw({ ...draw, day: days[0], when: draw.when || "Night · at the house" });
    }
    setPlanning(false);
    setOpen(null);
    setFromPlan(true);
  };
  const [fromPlan, setFromPlan] = useState(false);

  const edit = (i: number, patch: Partial<Round>) => setRounds(rounds.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const counts = (r: Round, kind: "team" | "individual", on: boolean): Round["counts"] =>
    on ? [...new Set([...r.counts, kind])] : r.counts.filter((c) => c !== kind);
  const courseNames = s.courses.map((c) => c.name);

  const submit = async () => {
    const clean = rounds.map((r) => ({ ...r, title: r.title.trim(), when: r.when.trim(), format: r.format.trim(), course: r.course.trim() || "Course to be confirmed" }));
    if (!clean.length) return fail("Add at least one round.");
    if (clean.some((r) => !r.title)) return fail("Give each round a name.");
    if (clean.some((r) => r.points.some((p) => !Number.isFinite(p) || p < 0) || r.points[1] > r.points[0] || r.points[2] > r.points[1])) {
      return fail("Points go 1st ≥ 2nd ≥ 3rd, none below zero.");
    }
    if (!draw.title.trim()) return fail("Give the team draw a name.");
    if (flights.some((f) => !f.label.trim())) return fail("Give each flight a name.");
    if (await save({ rounds: clean, draw: { ...draw, title: draw.title.trim() }, flights })) next();
  };

  return (
    <>
      <p className="setup-lede">{planning ? "Start with the shape of the trip. You'll get a recommended plan to adjust." : "The rounds, in order. Tap one to change it. Rounds that pay points count for the team trophy."}</p>
      {planning ? <Planner courses={s.courses} onUse={usePlan} onCancel={isExample ? undefined : () => setPlanning(false)} /> : (
        <button type="button" className="desk-link plan-again" onClick={() => setPlanning(true)}>Plan it for me instead</button>
      )}
      {!planning && <>
      {fromPlan && <p className="plan-done">Here&apos;s your plan. Tap any round to change it, or add one at the bottom. Save when it looks right.</p>}
      <datalist id="setup-courses">{courseNames.map((n) => <option key={n} value={n} />)}</datalist>
      <ul className="setup-list">
        {rounds.map((r, i) => {
          const pays = r.points[0] > 0;
          return (
            <li key={r.id} className="setup-card">
              <button type="button" className="setup-card-head" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>
                <span className="setup-card-chip">{r.day}</span>
                <span className="setup-card-title">{r.title || "New round"}<small>{r.holes} holes · {r.when}{pays ? ` · ${r.points.join("·")} pts` : " · for fun"}</small></span>
                <span className="setup-card-open" aria-hidden="true">{open === r.id ? "–" : "+"}</span>
              </button>
              {open === r.id && (
                <div className="desk-form setup-card-body">
                  <Text label="Name" value={r.title} onChange={(v) => edit(i, { title: v })} placeholder="e.g. Opening round" max={40} />
                  <div className="desk-form-row three">
                    <label>Day
                      <select className="desk-select" value={r.day} onChange={(e) => edit(i, { day: e.target.value })}>
                        {WEEKDAYS.map((d) => <option key={d} value={d}>{dayName(d)}</option>)}
                      </select>
                    </label>
                    <Text label="Time" value={r.when} onChange={(v) => edit(i, { when: v })} placeholder="Morning" max={30} />
                    <label>Holes
                      <select className="desk-select" value={r.holes} onChange={(e) => edit(i, { holes: Number(e.target.value) })}>
                        <option value={9}>9</option><option value={18}>18</option>
                      </select>
                    </label>
                  </div>
                  <label>How it&apos;s scored
                    <select className="desk-select" value={playOf(r)} onChange={(e) => setRounds(rounds.map((x, j) => (j === i ? withPlay(x, e.target.value as Play) : x)))}>
                      {(Object.keys(PLAYS) as Play[]).map((p) => <option key={p} value={p}>{PLAYS[p].label}</option>)}
                    </select>
                    <small className="setup-hint">{PLAYS[playOf(r)].short}</small>
                  </label>
                  <Text label="What golfers see" value={r.format} onChange={(v) => edit(i, { format: v })} placeholder="e.g. 4-person best ball" max={60} />
                  <label>Course
                    <input className="desk-input" list="setup-courses" value={r.course} maxLength={60} onChange={(e) => edit(i, { course: e.target.value })} placeholder="Course to be confirmed" />
                  </label>
                  <label className="setup-check"><input type="checkbox" checked={pays} onChange={(e) => edit(i, { points: e.target.checked ? [6, 4, 2] : [0, 0, 0], counts: counts(r, "team", e.target.checked), teamScore: e.target.checked ? PLAYS[playOf(r)].teamScore : "" })} /> Pays team points</label>
                  {pays && (
                    <div className="desk-form-row three">
                      <Num label="1st" value={r.points[0]} onChange={(v) => edit(i, { points: [v, r.points[1], r.points[2]] })} min={0} max={99} />
                      <Num label="2nd" value={r.points[1]} onChange={(v) => edit(i, { points: [r.points[0], v, r.points[2]] })} min={0} max={99} />
                      <Num label="3rd" value={r.points[2]} onChange={(v) => edit(i, { points: [r.points[0], r.points[1], v] })} min={0} max={99} />
                    </div>
                  )}
                  <label className="setup-check"><input type="checkbox" checked={r.counts.includes("individual")} onChange={(e) => edit(i, { counts: counts(r, "individual", e.target.checked) })} /> Counts for the individual title</label>
                  <label className="setup-check"><input type="radio" name="title-round" checked={!!r.titleRound} onChange={() => setRounds(rounds.map((x, j) => ({ ...x, titleRound: j === i })))} /> Flights play this round (it&apos;s highlighted)</label>
                  <details className="desk-details">
                    <summary>More details</summary>
                    <div className="desk-form setup-flat">
                      <Text label="About the course" value={r.courseNote} onChange={(v) => edit(i, { courseNote: v })} placeholder="e.g. Save the best course for last · 20 min" max={100} />
                      <Text label="Who plays together" value={r.groups} onChange={(v) => edit(i, { groups: v })} placeholder="e.g. Your team, all four together" max={80} />
                      <Text label="Handicap" value={r.allowance} onChange={(v) => edit(i, { allowance: v })} placeholder="e.g. Full course handicap" max={100} />
                      <Text label="Team score" value={r.teamScore} onChange={(v) => edit(i, { teamScore: v })} placeholder="e.g. Best net score from your four on each hole" max={100} />
                    </div>
                  </details>
                  <div className="desk-actions">
                    <button type="button" className="desk-btn" disabled={i === 0} onClick={() => setRounds(move(rounds, i, -1))}>Move up</button>
                    <button type="button" className="desk-btn" disabled={i === rounds.length - 1} onClick={() => setRounds(move(rounds, i, 1))}>Move down</button>
                    <button type="button" className="desk-btn danger" onClick={() => { setRounds(rounds.filter((_, j) => j !== i)); setOpen(null); }}><TrashIcon /> Remove</button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <button type="button" className="desk-btn wide" onClick={() => { const r = blankRound(rounds.map((x) => x.id)); setRounds([...rounds, r]); setOpen(r.id); }}>Add a round</button>

      <h3 className="setup-sub">The team draw</h3>
      <div className="desk-form">
        <div className="desk-form-row">
          <label>Day
            <select className="desk-select" value={draw.day} onChange={(e) => setDraw({ ...draw, day: e.target.value })}>
              {WEEKDAYS.map((d) => <option key={d} value={d}>{dayName(d)}</option>)}
            </select>
          </label>
          <Text label="When" value={draw.when} onChange={(v) => setDraw({ ...draw, when: v })} placeholder="Night · at the house" max={40} />
        </div>
        <Text label="Name" value={draw.title} onChange={(v) => setDraw({ ...draw, title: v })} placeholder="The team draw" max={40} />
        <label>How it works<textarea className="desk-input desk-textarea" rows={3} maxLength={300} value={draw.note} onChange={(e) => setDraw({ ...draw, note: e.target.value })} /></label>
      </div>

      <details className="desk-details">
        <summary>Flights for the individual title</summary>
        <div className="desk-form">
          {flights.map((f, i) => (
            <div key={f.id} className="desk-form-row three">
              <Text label={`Flight ${f.id}`} value={f.label} onChange={(v) => setFlights(flights.map((x, j) => (j === i ? { ...x, label: v } : x)))} max={20} />
              <Text label="Who" value={f.who} onChange={(v) => setFlights(flights.map((x, j) => (j === i ? { ...x, who: v } : x)))} max={40} />
              <Text label="Tees off" value={f.tee} onChange={(v) => setFlights(flights.map((x, j) => (j === i ? { ...x, tee: v } : x)))} max={20} />
            </div>
          ))}
        </div>
      </details>
      </>}
      <StepFoot onSave={submit} onSkip={next} saving={saving} />
    </>
  );
}
