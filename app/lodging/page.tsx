"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Backdrop from "@/components/Backdrop";
import { Badge } from "@/components/Brand";
import TabBar from "@/components/TabBar";
import HelpButton from "@/components/HelpButton";
import MeButton from "@/components/MeButton";
import { supabase } from "@/lib/supabase";
import { TRIP_SLUG, getPasscode, windowLabel, type Board, type House } from "@/lib/board";
import { useSettings } from "@/components/Settings";

// The real house, once the organizer marks it booked and fills it in on the Trip desk.
function BookedHouse({ h }: { h: House }) {
  const maps = h.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(h.address)}` : null;
  return (
    <article className="lodge panel booked">
      <div className="lodge-body">
        <span className="lodge-booked">Booked</span>
        <h2 className="lodge-name">{h.name}</h2>
        {h.address && <p className="lodge-where">{h.address}</p>}
        <dl className="lodge-rows">
          {h.checkin && <div><dt>Check-in</dt><dd>{h.checkin}</dd></div>}
          {h.checkout && <div><dt>Check-out</dt><dd>{h.checkout}</dd></div>}
          {h.notes && <div><dt>Good to know</dt><dd className="lodge-notes">{h.notes}</dd></div>}
        </dl>
        <div className="lodge-actions">
          {maps && <a className="btn small" href={maps} target="_blank" rel="noopener noreferrer">Directions</a>}
          {h.link && <a className="btn small ghost" href={h.link} target="_blank" rel="noopener noreferrer">See the listing</a>}
        </div>
      </div>
    </article>
  );
}

// Full-screen photo viewer: swipe or use the arrows; Esc or the X closes it.
function Viewer({ start, onClose }: { start: number; onClose: () => void }) {
  const strip = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(start);
  const { lodging: house } = useSettings();
  const n = house.photos.length;
  const go = (i: number) => {
    const el = strip.current;
    if (el) el.scrollTo({ left: Math.max(0, Math.min(n - 1, i)) * el.clientWidth, behavior: "smooth" });
  };
  useEffect(() => {
    const el = strip.current;
    if (el) el.scrollLeft = start * el.clientWidth;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [start]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(index + 1);
      if (e.key === "ArrowLeft") go(index - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label="House photos">
      <div className="viewer-bar">
        <span className="viewer-count">{index + 1} / {n}</span>
        <button className="viewer-x" onClick={onClose} aria-label="Close photos" autoFocus>×</button>
      </div>
      <div
        className="viewer-strip"
        ref={strip}
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
      >
        {house.photos.map((p) => (
          <figure key={p.src}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.src} alt={p.alt} />
            <figcaption>{p.alt}</figcaption>
          </figure>
        ))}
      </div>
      {index > 0 && <button className="viewer-arrow prev" onClick={() => go(index - 1)} aria-label="Previous photo">‹</button>}
      {index < n - 1 && <button className="viewer-arrow next" onClick={() => go(index + 1)} aria-label="Next photo">›</button>}
    </div>
  );
}

// A row of thumbnails; each opens the viewer at that photo.
function Thumbs({ onOpen }: { onOpen: (i: number) => void }) {
  const { lodging: house } = useSettings();
  if (!house.photos.length) return null;
  return (
    <div className="lodge-thumbs-row">
      <span className="lodge-thumbs-label">Photos</span>
      <div className="lodge-thumbs">
        {house.photos.map((p, i) => (
          <button key={p.src} onClick={() => onOpen(i)} aria-label={`Open photo ${i + 1}: ${p.alt}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.src} alt="" loading="lazy" />
          </button>
        ))}
      </div>
    </div>
  );
}

// Swipeable photo strip with dots (dots only appear once there's more than one photo). Tap a photo to open it full screen.
function Photos({ tag, onOpen }: { tag: string; onOpen: (i: number) => void }) {
  const [index, setIndex] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  const { lodging: house } = useSettings();
  // No photos yet: a simple drawing of a house in their place.
  if (!house.photos.length) return (
    <div className="lodge-photo lodge-photo-empty">
      <svg viewBox="0 0 120 80" aria-hidden="true">
        <path d="M20 44 L60 16 L100 44" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        <path d="M30 40 V68 H90 V40" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M53 68 V52 H67 V68" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M8 68 H112" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <span className={tag === "Booked" ? "lodge-tag booked" : "lodge-tag"}>{tag}</span>
    </div>
  );
  return (
    <div className="lodge-photo">
      <div
        className="lodge-strip"
        ref={strip}
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
      >
        {house.photos.map((p, i) => (
          <button key={p.src} className="lodge-shot" onClick={() => onOpen(i)} aria-label={`Open photo ${i + 1} full screen`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.src} alt={p.alt} />
          </button>
        ))}
      </div>
      {house.photos.length > 1 && (
        <div className="lodge-dots" aria-hidden="true">
          {house.photos.map((p, i) => <i key={p.src} className={i === index ? "on" : ""} />)}
        </div>
      )}
      <span className={tag === "Booked" ? "lodge-tag booked" : "lodge-tag"}>{tag}</span>
    </div>
  );
}

export default function LodgingPage() {
  // The example listing (or the one saved in the trip setup) until the real house is booked.
  const { site: SITE, lodging: house } = useSettings();
  // Booked: the listing below is the house (unless the organizer entered a different one on the Trip desk).
  const [booked, setBooked] = useState<House | null>(null);
  const [isBooked, setIsBooked] = useState(false);
  useEffect(() => {
    supabase.rpc("get_board", { p_slug: TRIP_SLUG, p_passcode: getPasscode() }).then(({ data }) => {
      const b = data as Board | null;
      // The locked weekend, e.g. "Apr 1–4 · 3 nights", once the dates are set.
      const w = b?.windows?.find((x) => x.id === b.trip.locked_window_id);
      if (w) { const nights = Math.round((Date.parse(w.end_date) - Date.parse(w.start_date)) / 864e5); setStay(`${windowLabel(w)} · ${nights} night${nights === 1 ? "" : "s"}`); }
      if (!b?.trip?.house_booked_at) return;
      setIsBooked(true);
      // Only a different listing link means a different house; a name just retitles this one.
      if (b.trip.house?.link && b.trip.house.link !== house.link.href) setBooked(b.trip.house);
      else setExtra(b.trip.house ?? {});
    });
  }, [house.link.href]);
  const [extra, setExtra] = useState<House>({});
  const [stay, setStay] = useState<string | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);

  return (
    <>
      <Backdrop photo="scene" only deep />
      <header className="wrap gb-head">
        <div className="brand-lockup">
          <Link href="/" className="logo-link" aria-label={`${SITE.name} home`}><Badge size={44} /></Link>
          <p className="eyebrow">{SITE.name} · {SITE.year}</p>
          <HelpButton />
          <MeButton />
        </div>
        <h1 className="gb-title">Where we&apos;ll <em>stay</em></h1>
        <p className="lede">{booked ? "It’s booked. Here’s everything you need to find it." : isBooked ? <>It&apos;s booked{stay ? <>: {stay}</> : ""}.</> : <>Booking soon. Here&apos;s the kind of place we&apos;re after.</>}</p>
      </header>

      <main className="wrap lodge-main single">
        {booked ? <BookedHouse h={booked} /> : (
        <article className={isBooked ? "lodge panel booked" : "lodge panel"}>
          <Photos tag={isBooked ? "Booked" : house.tag} onOpen={setViewing} />
          <div className="lodge-body">
            <h2 className="lodge-name">{(isBooked && extra.name) || house.name}</h2>
            <p className="lodge-where">{house.where}</p>
            <div className="lodge-stats">
              {house.stats.map(([v, l]) => (
                <span key={l}><b>{v}</b>{l}</span>
              ))}
            </div>
            <dl className="lodge-rows">
              {isBooked && stay && <div><dt>Booked</dt><dd>{stay}</dd></div>}
              {isBooked && extra.address && <div><dt>Address</dt><dd>{extra.address}</dd></div>}
              <Thumbs onOpen={setViewing} />
              {extra.checkin && <div><dt>Check-in</dt><dd>{extra.checkin}</dd></div>}
              {extra.checkout && <div><dt>Check-out</dt><dd>{extra.checkout}</dd></div>}
              {house.rows.map(([label, detail]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{detail}</dd>
                </div>
              ))}
              {extra.notes && <div><dt>Good to know</dt><dd className="lodge-notes">{extra.notes}</dd></div>}
            </dl>
            <div className="lodge-actions">
              {isBooked && extra.address && (
                <a className="btn small" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(extra.address)}`} target="_blank" rel="noopener noreferrer">Directions</a>
              )}
              {house.link.href && <a className="btn small ghost" href={house.link.href} target="_blank" rel="noopener noreferrer">{house.link.label}</a>}
            </div>
          </div>
        </article>
        )}
        {!booked && !isBooked && <p className="gb-note">An example, not a booking. The actual house depends on the dates and how many of us are in.</p>}
      </main>

      <footer className="wrap">
        <p className="signoff">{SITE.name} · Est. {SITE.year}</p>
      </footer>
      <TabBar />
      {viewing !== null && <Viewer start={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}
