"use client";

import { useState } from "react";
import { Num, StepFoot } from "@/components/setup/parts";
import { TrashIcon } from "@/components/DeskIcons";
import { supabase } from "@/lib/supabase";
import { addDays, windowLabel } from "@/lib/board";
import type { StepProps } from "@/components/setup/types";

// Step 2: how many can come, how many it takes to go, and the weekends everyone votes on.
export default function GroupStep({ trip, windows, save, run, next, saving, fail }: StepProps) {
  const [max, setMax] = useState(trip.max_golfers);
  const [min, setMin] = useState(trip.min_golfers ?? Math.min(8, trip.max_golfers));
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

  const add = async () => {
    if (!start || !end) return fail("Pick the first and last day.");
    if (end < start) return fail("The last day comes after the first.");
    if (await run(supabase.from("date_windows").insert({ trip_id: trip.id, start_date: start, end_date: end }), "Dates added")) {
      setStart(""); setEnd("");
    }
  };
  const remove = async (id: string) => {
    if (id === trip.locked_window_id) return fail("These dates are locked in. Unlock them on the Trip desk first.");
    // Only ask when it matters: once golfers have voted on these dates, removing them drops those votes.
    const { count } = await supabase.from("answers").select("window_id", { count: "exact", head: true }).eq("window_id", id);
    if (count && !window.confirm(`Remove these dates? ${count === 1 ? "1 golfer has" : `${count} golfers have`} voted on them, and those votes go too.`)) return;
    run(supabase.from("date_windows").delete().eq("id", id), "Dates removed");
  };
  const submit = async () => {
    if (!Number.isInteger(max) || max < 1 || max > 40) return fail("Spots must be a whole number from 1 to 40.");
    if (!Number.isInteger(min) || min < 1 || min > max) return fail("The headcount to go must be from 1 to the number of spots.");
    if (!windows.length) return fail("Add at least one set of dates to vote on.");
    if (await save({}, { max_golfers: max, min_golfers: min })) next();
  };

  return (
    <>
      <p className="setup-lede">Who&apos;s coming and when. Golfers vote on the dates; you lock one in on the Trip desk.</p>
      <div className="desk-form">
        <div className="desk-form-row">
          <Num label="Spots" value={max} onChange={setMax} min={1} max={40} hint="The most who can say yes." />
          <Num label="Needed to go" value={min} onChange={setMin} min={1} max={40} hint="Headcount to book it." />
        </div>
      </div>

      <h3 className="setup-sub">Dates to vote on</h3>
      <ul className="desk-list">
        {windows.length === 0 && <li className="desk-empty">No dates yet. Add two or three options below.</li>}
        {windows.map((w) => (
          <li key={w.id} className="desk-row">
            <div className="desk-row-top">
              <span className="desk-name">{windowLabel(w)}</span>
              {w.id === trip.locked_window_id && <span className="desk-pill">Locked</span>}
              <button type="button" className="desk-icon sm danger" aria-label={`Remove ${windowLabel(w)}`} onClick={() => remove(w.id)}><TrashIcon /></button>
            </div>
          </li>
        ))}
      </ul>
      <div className="desk-form setup-gap">
        <div className="desk-form-row">
          <label>First day<input className="desk-input" type="date" value={start} onChange={(e) => { setStart(e.target.value); if (e.target.value && !end) setEnd(addDays(e.target.value, 3)); }} /></label>
          <label>Last day<input className="desk-input" type="date" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} /></label>
        </div>
        <button type="button" className="desk-btn" onClick={add}>Add these dates</button>
      </div>
      <StepFoot onSave={submit} onSkip={next} saving={saving} />
    </>
  );
}
