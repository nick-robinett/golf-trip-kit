"use client";

import { useState } from "react";
import { Num, StepFoot, Text } from "@/components/setup/parts";
import { TrashIcon } from "@/components/DeskIcons";
import { blankCourse, blankHoles, blankTee, courseProblems, newId } from "@/lib/setup";
import type { Course, Hole, Tee } from "@/lib/courses";
import type { StepProps } from "@/components/setup/types";

// Step 4: scorecards for live scoring and net scores. Copy them from each course's official card.
export default function CoursesStep({ s, save, next, saving, fail }: StepProps) {
  const [courses, setCourses] = useState<Course[]>(s.courses);
  const [open, setOpen] = useState<string | null>(s.courses.length === 1 ? s.courses[0].id : null);

  const edit = (i: number, patch: Partial<Course>) => setCourses(courses.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const editHole = (i: number, n: number, patch: Partial<Hole>) => {
    const holes = courses[i].holes.map((h) => (h.n === n ? { ...h, ...patch } : h));
    edit(i, { holes, par: holes.reduce((t, h) => t + h.par, 0) });
  };
  const editTee = (i: number, k: number, patch: Partial<Tee>) => edit(i, { tees: courses[i].tees.map((t, j) => (j === k ? { ...t, ...patch } : t)) });
  const renameTee = (i: number, k: number, name: string) => {
    // Hole yardages are kept per tee name, so they follow the rename.
    const old = courses[i].tees[k].name;
    edit(i, {
      tees: courses[i].tees.map((t, j) => (j === k ? { ...t, name } : t)),
      holes: courses[i].holes.map((h) => { const { [old]: y, ...rest } = h.yards; return y === undefined ? h : { ...h, yards: { ...rest, [name]: y } }; }),
    });
  };

  const submit = async () => {
    if (!courses.length) return fail("Keep at least one course, so scoring has a card to use.");
    const problems = courses.flatMap(courseProblems);
    if (problems.length) return fail(problems[0]);
    // A new course gets a lasting id from its name; saved rounds refer to it, so existing ids never change.
    const kept = s.courses.map((c) => c.id);
    const taken = [...kept];
    const clean = courses.map((c) => {
      const id = kept.includes(c.id) ? c.id : newId(c.name, taken);
      taken.push(id);
      return { ...c, id, name: c.name.trim(), kind: c.kind.trim() || `Par ${c.holes.reduce((t, h) => t + h.par, 0)}`, par: c.holes.reduce((t, h) => t + h.par, 0) };
    });
    if (await save({ courses: clean })) next();
  };

  return (
    <>
      <p className="setup-lede">Optional. Name the courses you&apos;re playing and they go on the Area map by themselves. Until you add a course&apos;s exact card, scoring uses a standard par-72 card, which is fine unless you want exact handicap strokes.</p>
      <ul className="setup-list">
        {courses.map((c, i) => (
          <li key={c.id} className="setup-card">
            <button type="button" className="setup-card-head" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>
              <span className="setup-card-chip">{c.holes.length}</span>
              <span className="setup-card-title">{c.name || "New course"}<small>Par {c.holes.reduce((t, h) => t + h.par, 0)} · {c.tees.map((t) => t.name).join(", ")}</small></span>
              <span className="setup-card-open" aria-hidden="true">{open === c.id ? "–" : "+"}</span>
            </button>
            {open === c.id && (
              <div className="desk-form setup-card-body">
                <Text label="Course name" value={c.name} onChange={(v) => edit(i, { name: v })} placeholder="e.g. Pine Ridge Golf Club" max={60} />
                <div className="desk-form-row">
                  <Text label="Short description" value={c.kind} onChange={(v) => edit(i, { kind: v })} placeholder="e.g. Public · Par 72" max={40} />
                  <label>Holes
                    <select className="desk-select" value={c.holes.length} onChange={(e) => {
                      const n = Number(e.target.value) as 9 | 18;
                      if (window.confirm(`Switch to ${n} holes? The pars and stroke indexes start over.`)) { const holes = blankHoles(n); edit(i, { holes, par: holes.reduce((t, h) => t + h.par, 0) }); }
                    }}>
                      <option value={9}>9</option><option value={18}>18</option>
                    </select>
                  </label>
                </div>

                <details className="desk-details">
                <summary>Exact scorecard (optional): par, stroke index, rating and slope</summary>
                <h4 className="setup-mini">Holes</h4>
                <div className="setup-holes" role="table" aria-label={`${c.name || "Course"} holes`}>
                  <div className="setup-holes-row head" role="row"><span>Hole</span><span>Par</span><span>Index (men)</span><span>Index (women)</span></div>
                  {c.holes.map((h) => (
                    <div key={h.n} className="setup-holes-row" role="row">
                      <b>{h.n}</b>
                      <select className="desk-select" value={h.par} aria-label={`Hole ${h.n} par`} onChange={(e) => editHole(i, h.n, { par: Number(e.target.value) })}>
                        {[3, 4, 5, 6].map((p) => <option key={p} value={p}>{p}</option>)}
                      </select>
                      <input className="desk-input" type="number" inputMode="numeric" min={1} max={c.holes.length} value={h.hcpMen} aria-label={`Hole ${h.n} men's stroke index`} onChange={(e) => editHole(i, h.n, { hcpMen: Number(e.target.value) })} />
                      <input className="desk-input" type="number" inputMode="numeric" min={1} max={c.holes.length} value={h.hcpWomen} aria-label={`Hole ${h.n} women's stroke index`} onChange={(e) => editHole(i, h.n, { hcpWomen: Number(e.target.value) })} />
                    </div>
                  ))}
                  <div className="setup-holes-row foot" role="row"><span>Total</span><b>{c.holes.reduce((t, h) => t + h.par, 0)}</b><span /><span /></div>
                </div>
                <small className="setup-hint">Stroke index (or &quot;handicap&quot;) ranks the holes from hardest (1) to easiest. It decides where net strokes fall.</small>

                <h4 className="setup-mini">Tees</h4>
                {c.tees.map((t, k) => (
                  <div key={k} className="setup-tee">
                    <div className="setup-tee-top">
                      <input type="color" className="setup-color" value={t.color} aria-label={`${t.name} tee color`} onChange={(e) => editTee(i, k, { color: e.target.value })} />
                      <input className="desk-input" value={t.name} maxLength={20} aria-label="Tee name" placeholder="e.g. Blue" onChange={(e) => renameTee(i, k, e.target.value)} />
                      <button type="button" className="desk-icon sm danger" aria-label={`Remove ${t.name} tees`} disabled={c.tees.length === 1} onClick={() => edit(i, { tees: c.tees.filter((_, j) => j !== k) })}><TrashIcon /></button>
                    </div>
                    <div className="desk-form-row three">
                      <Num label="Yards" value={t.yards} onChange={(v) => editTee(i, k, { yards: v })} min={0} max={9000} />
                      <Num label="Rating (men)" value={t.men.rating} step={0.1} onChange={(v) => editTee(i, k, { men: { ...t.men, rating: v } })} />
                      <Num label="Slope (men)" value={t.men.slope} onChange={(v) => editTee(i, k, { men: { ...t.men, slope: v } })} />
                    </div>
                    <label className="setup-check"><input type="checkbox" checked={!!t.women} onChange={(e) => editTee(i, k, { women: e.target.checked ? { rating: t.men.rating + 5, slope: t.men.slope + 6 } : null })} /> Women&apos;s rating too</label>
                    {t.women && (
                      <div className="desk-form-row">
                        <Num label="Rating (women)" value={t.women.rating} step={0.1} onChange={(v) => editTee(i, k, { women: { ...t.women!, rating: v } })} />
                        <Num label="Slope (women)" value={t.women.slope} onChange={(v) => editTee(i, k, { women: { ...t.women!, slope: v } })} />
                      </div>
                    )}
                  </div>
                ))}
                <button type="button" className="desk-btn" onClick={() => edit(i, { tees: [...c.tees, blankTee(c.tees.some((t) => t.name === "Blue") ? "" : "Blue")] })}>Add a tee</button>

                <details className="desk-details">
                  <summary>Yards on each hole (optional)</summary>
                  <div className="setup-yards" style={{ ["--tees" as string]: c.tees.length }}>
                    <div className="setup-yards-row head"><span>Hole</span>{c.tees.map((t, k) => <span key={k}>{t.name}</span>)}</div>
                    {c.holes.map((h) => (
                      <div key={h.n} className="setup-yards-row">
                        <b>{h.n}</b>
                        {c.tees.map((t, k) => (
                          <input key={k} className="desk-input" type="number" inputMode="numeric" min={0} max={800} value={h.yards[t.name] ?? ""} aria-label={`Hole ${h.n} ${t.name} yards`}
                            onChange={(e) => {
                              const { [t.name]: _, ...rest } = h.yards; // eslint-disable-line @typescript-eslint/no-unused-vars
                              editHole(i, h.n, { yards: e.target.value === "" ? rest : { ...rest, [t.name]: Number(e.target.value) } });
                            }} />
                        ))}
                      </div>
                    ))}
                  </div>
                </details>
                </details>

                <div className="desk-actions">
                  <button type="button" className="desk-btn danger" onClick={() => {
                    if (!window.confirm(`Remove ${c.name || "this course"}? Rounds already scored on it lose their scorecard.`)) return;
                    setCourses(courses.filter((_, j) => j !== i)); setOpen(null);
                  }}><TrashIcon /> Remove course</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      <button type="button" className="desk-btn wide" onClick={() => { const c = blankCourse(courses.map((x) => x.id)); setCourses([...courses, c]); setOpen(c.id); }}>Add a course</button>
      <StepFoot onSave={submit} onSkip={next} saving={saving} skipLabel="Skip: use the standard card" />
    </>
  );
}
