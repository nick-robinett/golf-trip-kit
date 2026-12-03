"use client";

import { useState } from "react";
import { Num, SpotPicker, StepFoot, Text } from "@/components/setup/parts";
import { TrashIcon } from "@/components/DeskIcons";
import { blankPlace, estimateDrive } from "@/lib/setup";
import type { Category, Place } from "@/lib/places";
import type { StepProps } from "@/components/setup/types";

const CATS: { id: Category; label: string; add: string }[] = [
  { id: "golf", label: "Golf", add: "Add a course" },
  { id: "food", label: "Eat and drink", add: "Add a place to eat" },
  { id: "supplies", label: "Stock up", add: "Add a store" },
  { id: "away", label: "Airports", add: "Add an airport" },
];
const AMENITIES = [["food", "Food"], ["bar", "Bar"], ["range", "Range"], ["green", "Putting green"]] as const;

// Step 5: the Area map. Where you're staying (drive times start there) and the pins around it.
export default function MapStep({ s, trip, save, next, saving, fail }: StepProps) {
  // The starter spot is a placeholder, so a map that's never been saved starts with no location.
  const [origin, setOrigin] = useState("origin" in trip.settings ? s.origin : { ...s.origin, lat: 0, lon: 0 });
  // Demo pins aren't worth keeping, so a site that's never saved its map starts with an empty list.
  const [places, setPlaces] = useState<Place[]>(s.saved && s.places.some((p) => !p.name.startsWith("Demo ")) ? s.places : []);
  const [open, setOpen] = useState<number | null>(null);
  const [cat, setCat] = useState<Category>("golf");

  const edit = (i: number, patch: Partial<Place>) => setPlaces(places.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const originSet = origin.lat !== 0 || origin.lon !== 0;

  const submit = async () => {
    if (!originSet) return fail("Set where you're staying first. Drive times start there.");
    const clean = places.map((p) => ({ ...p, name: p.name.trim(), kind: p.kind.trim() }));
    if (clean.some((p) => !p.name)) return fail("Give each place a name.");
    if (clean.some((p) => p.lat === 0 && p.lon === 0)) return fail(`Set a location for ${clean.find((p) => p.lat === 0 && p.lon === 0)!.name}.`);
    if (await save({ origin: { ...origin, name: origin.name.trim() || "The house", address: origin.address.trim() }, places: clean })) next();
  };

  return (
    <>
      <p className="setup-lede">The Area map: where you&apos;re staying, then the courses, food, stores and airports around it.</p>
      <h3 className="setup-sub">Where you&apos;re staying</h3>
      <div className="desk-form">
        <Text label="Name on the map" value={origin.name} onChange={(v) => setOrigin({ ...origin, name: v })} placeholder="The house" max={40} />
        <Text label="Address (optional)" value={origin.address} onChange={(v) => setOrigin({ ...origin, address: v })} placeholder="Shown on the map card" max={120} />
        <SpotPicker lat={origin.lat} lon={origin.lon} onPick={(p) => {
          setOrigin({ ...origin, lat: p.lat, lon: p.lon });
          // Moving the house changes every drive, so refresh the estimates.
          setPlaces(places.map((x) => (x.lat === 0 && x.lon === 0 ? x : { ...x, ...estimateDrive(p, x) })));
        }} />
      </div>

      <h3 className="setup-sub">Pins</h3>
      <div className="chips setup-chips" role="tablist" aria-label="Kind of place">
        {CATS.map((c) => (
          <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} className={cat === c.id ? "chip on" : "chip"} onClick={() => { setCat(c.id); setOpen(null); }}>
            {c.label} <small>{places.filter((p) => p.cat === c.id).length}</small>
          </button>
        ))}
      </div>
      <ul className="setup-list">
        {places.map((p, i) => p.cat !== cat ? null : (
          <li key={i} className="setup-card">
            <button type="button" className="setup-card-head" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
              <span className="setup-card-chip">{p.minutes}<small>min</small></span>
              <span className="setup-card-title">{p.name || "New place"}<small>{p.kind || (p.lat === 0 && p.lon === 0 ? "No location yet" : "")}</small></span>
              <span className="setup-card-open" aria-hidden="true">{open === i ? "–" : "+"}</span>
            </button>
            {open === i && (
              <div className="desk-form setup-card-body">
                <Text label="Name" value={p.name} onChange={(v) => edit(i, { name: v })} max={60} />
                <Text label="A few words" value={p.kind} onChange={(v) => edit(i, { kind: v })} placeholder={p.cat === "golf" ? "e.g. Public · Par 72" : "e.g. Burgers and a big patio"} max={60} />
                <SpotPicker lat={p.lat} lon={p.lon} from={originSet ? origin : undefined} onPick={(x) => edit(i, x)} />
                <div className="desk-form-row">
                  <Num label="Drive (minutes)" value={p.minutes} onChange={(v) => edit(i, { minutes: v })} min={0} max={600} />
                  <Num label="Miles" value={p.miles} step={0.1} onChange={(v) => edit(i, { miles: v })} min={0} max={1000} />
                </div>
                <small className="setup-hint">Drive times are filled in as an estimate. Change them if you know better.</small>
                {p.cat === "golf" && (
                  <>
                    <div className="desk-form-row">
                      <Text label="Type" value={p.course?.type ?? ""} onChange={(v) => edit(i, { course: { ...courseOf(p), type: v } })} placeholder="e.g. Public" max={30} />
                      <Num label="Par" value={p.course?.par ?? 72} onChange={(v) => edit(i, { course: { ...courseOf(p), par: v } })} min={27} max={80} />
                    </div>
                    <Text label="Note" value={p.course?.note ?? ""} onChange={(v) => edit(i, { course: { ...courseOf(p), note: v } })} placeholder="e.g. Best views in the area" max={100} />
                    <div className="setup-checks">
                      {AMENITIES.map(([k, label]) => (
                        <label key={k} className="setup-check"><input type="checkbox" checked={!!p.course?.[k]} onChange={(e) => edit(i, { course: { ...courseOf(p), [k]: e.target.checked } })} /> {label}</label>
                      ))}
                    </div>
                  </>
                )}
                <div className="desk-actions">
                  <button type="button" className="desk-btn danger" onClick={() => { setPlaces(places.filter((_, j) => j !== i)); setOpen(null); }}><TrashIcon /> Remove</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      <button type="button" className="desk-btn wide" onClick={() => { setPlaces([...places, blankPlace(cat)]); setOpen(places.length); }}>
        {CATS.find((c) => c.id === cat)!.add}
      </button>
      <StepFoot onSave={submit} onSkip={next} saving={saving} />
    </>
  );
}

const courseOf = (p: Place) => p.course ?? { type: "", par: 72, note: "", food: false, bar: false, range: false, green: false };
