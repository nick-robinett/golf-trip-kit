"use client";

import { useState } from "react";
import { windowDays, windowLabel, type DateWindow } from "@/lib/board";

// Pick a trip's dates like booking a flight: tap the first day, then the last. Dates already up for a
// vote are marked. Months page sideways; past days can't be picked.

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
const todayIso = () => { const t = new Date(); return iso(t.getFullYear(), t.getMonth(), t.getDate()); };

export default function RangeCalendar({ taken, onAdd, busy }: { taken: DateWindow[]; onAdd: (start: string, end: string) => Promise<unknown> | void; busy?: boolean }) {
  const now = new Date();
  const [view, setView] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const today = todayIso();

  const first = new Date(Date.UTC(view.y, view.m, 1));
  const lead = first.getUTCDay(); // Sunday-first grid
  const days = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => iso(view.y, view.m, i + 1))];
  const shift = (n: number) => setView(({ y, m }) => ({ y: m + n < 0 ? y - 1 : m + n > 11 ? y + 1 : y, m: (m + n + 12) % 12 }));
  const atStart = view.y === now.getFullYear() && view.m === now.getMonth();

  const tap = (d: string) => {
    if (!start || end || d < start) { setStart(d); setEnd(null); return; }
    if (d === start) { setEnd(d); return; }
    setEnd(d);
  };
  const inTaken = (d: string) => taken.some((w) => d >= w.start_date && d <= w.end_date);
  const pick = start && end ? { id: "new", start_date: start, end_date: end } as DateWindow : null;

  return (
    <div className="rcal">
      <div className="rcal-head">
        <button type="button" className="rcal-nav" onClick={() => shift(-1)} disabled={atStart} aria-label="Previous month">‹</button>
        <b>{MONTHS[view.m]} {view.y}</b>
        <button type="button" className="rcal-nav" onClick={() => shift(1)} aria-label="Next month">›</button>
      </div>
      <div className="rcal-grid" role="grid">
        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span key={i} className="rcal-dow">{d}</span>)}
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const past = d < today;
          const on = start && (d === start || d === end || (end && d > start && d < end));
          const edge = d === start || d === end;
          const cls = ["rcal-day", on ? "on" : "", edge ? "edge" : "", inTaken(d) ? "taken" : "", d === today ? "today" : ""].filter(Boolean).join(" ");
          return (
            <button key={d} type="button" className={cls} disabled={past} onClick={() => tap(d)} aria-pressed={!!on} aria-label={d}>
              {Number(d.slice(8))}
            </button>
          );
        })}
      </div>
      <div className="rcal-foot">
        <span>
          {pick ? <><b>{windowLabel(pick)}</b> · {windowDays(pick)}</> : start ? "Now tap the last day." : "Tap the first day of the trip."}
          {taken.length > 0 && <small> Dotted days are already up for a vote.</small>}
        </span>
        <button type="button" className="desk-btn solid" disabled={!pick || busy} onClick={async () => { await onAdd(start!, end!); setStart(null); setEnd(null); }}>Add these dates</button>
      </div>
    </div>
  );
}

