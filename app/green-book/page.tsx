"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import Backdrop from "@/components/Backdrop";
import { Badge } from "@/components/Brand";
import TabBar from "@/components/TabBar";
import HelpButton from "@/components/HelpButton";
import MeButton from "@/components/MeButton";
import AreaMap from "@/components/AreaMap";
import type { Category } from "@/lib/places";
import { useSettings } from "@/components/Settings";
import { mapColors, palette } from "@/lib/theme";

// "away" holds the airports: travel logistics, kept in their own filter rather than under every list.
type Filter = Category;
const FILTERS: { id: Filter; label: string }[] = [
  { id: "golf", label: "Golf" },
  { id: "food", label: "Eat and drink" },
  { id: "supplies", label: "Stock up" },
  { id: "away", label: "Airports" },
];
// The checklist shown under each course. A check means the club lists it; a dash means it isn't listed.
const AMENITIES = [["food", "Food"], ["bar", "Bar"], ["range", "Range"], ["green", "Putting"]] as const;

function Check() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const byTime = (a: { minutes: number }, b: { minutes: number }) => a.minutes - b.minutes;
const drive = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr ${m % 60} min`);

export default function GreenBook() {
  const [filter, setFilter] = useState<Filter>("golf");
  const [selected, setSelected] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ name: string; n: number } | null>(null);
  const { site: SITE, origin: ORIGIN, places: PLACES, theme } = useSettings();

  const list = useMemo(() => PLACES.filter((p) => p.cat === filter).sort(byTime), [filter, PLACES]);
  const onMap = list;
  const picked = PLACES.find((p) => p.name === selected) ?? null;

  const pick = (name: string, fly: boolean) => {
    setSelected(name);
    if (fly) {
      setFocus({ name, n: Date.now() });
      // Bring the map back into view so the move to the place is visible.
      document.querySelector(".map-frame")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  // One-line summary that changes with the filter, worked out from the place list.
  const nearest = list[0]?.minutes ?? 0;
  const farthest = list[list.length - 1]?.minutes ?? 0;
  const summary = {
    golf: `${list.length} courses within ${farthest} minutes of ${SITE.house}. Which ones we play is confirmed once tee times are booked.`,
    food: `${list.length} places to eat and drink, the closest ${nearest} minutes away.`,
    supplies: `Beer, groceries and gas, the closest ${nearest} minutes away.`,
    away: `Flying in? The closest airport is ${drive(nearest)}\u00a0away.`,
  }[filter];

  return (
    <>
      <Backdrop photo="green" only deep />
      <header className="wrap gb-head">
        <div className="brand-lockup">
          <Link href="/" className="logo-link" aria-label={`${SITE.name} home`}><Badge size={44} /></Link>
          <p className="eyebrow">{SITE.name} · {SITE.year}</p>
          <HelpButton />
          <MeButton />
        </div>
        <h1 className="gb-title">The area <em>map</em></h1>
        <p className="lede" aria-live="polite">{summary}</p>
      </header>

      <main className="wrap">
        <div className="chips" role="tablist" aria-label="Show on map">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              role="tab"
              aria-selected={filter === f.id}
              className={filter === f.id ? "chip on" : "chip"}
              onClick={() => { setFilter(f.id); setSelected(null); }}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="map-frame panel">
          <AreaMap origin={ORIGIN} colors={mapColors(palette(theme), theme.preset)} places={onMap} selected={selected} onSelect={(n) => pick(n, false)} focus={focus} />
          <div className="map-card" aria-live="polite">
            {picked ? (
              <>
                <div>
                  <div className="map-card-name">{picked.name}</div>
                  <div className="map-card-kind">{picked.kind}</div>
                </div>
                <div className="map-card-time"><b>{picked.minutes < 60 ? picked.minutes : `${Math.floor(picked.minutes / 60)}:${String(picked.minutes % 60).padStart(2, "0")}`}</b><span>{picked.minutes < 60 ? "min" : "hr:min"}</span></div>
              </>
            ) : (
              <>
                <div>
                  <div className="map-card-name"><span className="pin-home inline" /> {ORIGIN.name}</div>
                  <div className="map-card-kind">{ORIGIN.address ? `${ORIGIN.address} · ` : ""}drive times start here</div>
                </div>
                <div className="map-card-hint">Tap a pin</div>
              </>
            )}
          </div>
        </div>

        <section className="gb-list">
          <p className="hole">{FILTERS.find((f) => f.id === filter)!.label}</p>
          <ul className="places panel">
            {list.map((p) => (
              <li key={p.name + p.lat}>
                <button className={selected === p.name ? "place on" : "place"} onClick={() => pick(p.name, true)}>
                  <span className="place-text">
                    <span className="place-top">
                      <span className={`dot dot-${p.cat}`} aria-hidden="true" />
                      <span className="place-name">{p.name}</span>
                      <span className="place-time">{drive(p.minutes)}</span>
                    </span>
                    <span className="place-kind">{p.kind}</span>
                    {p.course && (
                      <>
                        <span className="course-note">{p.course.note}</span>
                        <span className="amenities" aria-label="Amenities the club lists">
                          {AMENITIES.map(([key, label]) => (
                            <span key={key} className={p.course![key] ? "amenity yes" : "amenity"}>
                              {p.course![key] ? <Check /> : <span className="amenity-dash" aria-hidden="true">–</span>}
                              <span>{label}</span>
                              {!p.course![key] && <span className="sr-only"> not listed</span>}
                            </span>
                          ))}
                        </span>
                      </>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <p className="gb-note">
          Drive times are estimates from {SITE.house}. Clubhouse hours change by season, so check before you go.
          A dash means the club doesn't list it, not that it isn't there.
        </p>
      </main>

      <footer className="wrap">
        <p className="signoff">{SITE.name} · Est. {SITE.year}</p>
        Map data © OpenStreetMap contributors · Map tiles by OpenFreeMap · Photo: Brandonrush, CC0, via Wikimedia Commons.
      </footer>
      <TabBar />
    </>
  );
}
