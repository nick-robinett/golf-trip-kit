"use client";

import { useState } from "react";
import { StepFoot, Text } from "@/components/setup/parts";
import { TrashIcon } from "@/components/DeskIcons";
import type { StepProps } from "@/components/setup/types";
import { readListingLink } from "@/lib/organizer";

// Step 6: the Lodging tab's example, the kind of place you're after. Once you book the real house,
// you enter it on the Trip desk and it takes over.
export default function LodgingStep({ s, save, next, saving, fail }: StepProps) {
  const [l, setL] = useState(s.lodging);
  const [paste, setPaste] = useState("");
  const [reading, setReading] = useState(false);
  const [got, setGot] = useState("");

  // Paste an Airbnb or Vrbo link and the card fills itself in (name, photo, bedrooms, baths); edit anything after.
  const fill = async () => {
    if (!paste.trim()) return;
    setReading(true); setGot("");
    try {
      const f = await readListingLink(paste.trim());
      setL({
        ...l,
        tag: l.tag === "Example" ? "The plan" : l.tag,
        name: f.name || l.name, where: f.where || l.where,
        stats: f.stats.length ? f.stats : l.stats,
        photos: f.photo ? [{ src: f.photo, alt: f.name || "The house" }] : l.photos,
        link: { href: f.link, label: "See it on " + f.site },
      });
      setGot("Filled in from " + f.site + ". Check it over, then save.");
      setPaste("");
    } catch (e) { fail((e as Error).message); }
    setReading(false);
  };

  const submit = async () => {
    if (!l.name.trim()) return fail("Give the place a name, even a rough one like \"A big house near the courses\".");
    if (l.link.href.trim()) { try { new URL(l.link.href.trim()); } catch { return fail("The link should start with https://"); } }
    const clean = {
      ...l,
      tag: l.tag.trim() || "Example", name: l.name.trim(), where: l.where.trim(), photos: l.photos.slice(0, 6),
      stats: l.stats.filter(([v, k]) => v.trim() && k.trim()),
      rows: l.rows.filter(([k, v]) => k.trim() && v.trim()),
      link: { href: l.link.href.trim(), label: l.link.label.trim() || "See the listing" },
    };
    if (await save({ lodging: clean })) next();
  };

  return (
    <>
      <p className="setup-lede">What golfers see on the Lodging tab before the house is booked. Book it later and the real details take over.</p>
      <div className="desk-form">
        <label>Have a listing in mind? Paste the link
          <div className="desk-inline">
            <input className="desk-input" type="url" value={paste} placeholder="https://www.airbnb.com/rooms/…" onChange={(e) => setPaste(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); fill(); } }} />
            <button type="button" className="desk-btn" disabled={reading} onClick={fill}>{reading ? "Reading…" : "Fill in"}</button>
          </div>
          <small className="setup-hint">{got || "Use the listing's public page, the one you'd book from (airbnb.com/rooms/… or vrbo.com/…), not a reservation or guest link. It fills in the name, a photo, bedrooms and baths. Or type it all below."}</small>
        </label>
      </div>
      {l.photos[0] && (
        <div className="setup-photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={l.photos[0].src} alt="" />
          <button type="button" className="desk-link" onClick={() => setL({ ...l, photos: [] })}>Remove photo</button>
        </div>
      )}
      <div className="desk-form setup-gap">
        <div className="desk-form-row">
          <Text label="Label" value={l.tag} onChange={(v) => setL({ ...l, tag: v })} placeholder="Example" max={20} />
          <Text label="Where" value={l.where} onChange={(v) => setL({ ...l, where: v })} placeholder="Near the courses · Airbnb" max={60} />
        </div>
        <Text label="Name" value={l.name} onChange={(v) => setL({ ...l, name: v })} placeholder="A big house for the group" max={60} />

        <h4 className="setup-mini">Quick facts</h4>
        {l.stats.map(([v, k], i) => (
          <div key={i} className="setup-pair">
            <input className="desk-input" value={v} maxLength={6} placeholder="5" aria-label={`Fact ${i + 1} number`} onChange={(e) => setL({ ...l, stats: l.stats.map((x, j) => (j === i ? [e.target.value, x[1]] : x)) })} />
            <input className="desk-input" value={k} maxLength={20} placeholder="bedrooms" aria-label={`Fact ${i + 1} label`} onChange={(e) => setL({ ...l, stats: l.stats.map((x, j) => (j === i ? [x[0], e.target.value] : x)) })} />
            <button type="button" className="desk-icon sm danger" aria-label={`Remove fact ${i + 1}`} onClick={() => setL({ ...l, stats: l.stats.filter((_, j) => j !== i) })}><TrashIcon /></button>
          </div>
        ))}
        {l.stats.length < 4 && <button type="button" className="desk-btn" onClick={() => setL({ ...l, stats: [...l.stats, ["", ""]] })}>Add a fact</button>}

        <h4 className="setup-mini">Details</h4>
        {l.rows.map(([k, v], i) => (
          <div key={i} className="setup-pair">
            <input className="desk-input" value={k} maxLength={20} placeholder="Beds" aria-label={`Detail ${i + 1} label`} onChange={(e) => setL({ ...l, rows: l.rows.map((x, j) => (j === i ? [e.target.value, x[1]] : x)) })} />
            <input className="desk-input" value={v} maxLength={100} placeholder="A bed for everyone" aria-label={`Detail ${i + 1}`} onChange={(e) => setL({ ...l, rows: l.rows.map((x, j) => (j === i ? [x[0], e.target.value] : x)) })} />
            <button type="button" className="desk-icon sm danger" aria-label={`Remove detail ${i + 1}`} onClick={() => setL({ ...l, rows: l.rows.filter((_, j) => j !== i) })}><TrashIcon /></button>
          </div>
        ))}
        {l.rows.length < 6 && <button type="button" className="desk-btn" onClick={() => setL({ ...l, rows: [...l.rows, ["", ""]] })}>Add a detail</button>}

        <h4 className="setup-mini">Button</h4>
        <div className="desk-form-row">
          <Text label="Button words" value={l.link.label} onChange={(v) => setL({ ...l, link: { ...l.link, label: v } })} placeholder="Browse rentals" max={30} />
          <Text label="Link" value={l.link.href} onChange={(v) => setL({ ...l, link: { ...l.link, href: v } })} placeholder="https://www.airbnb.com/" max={300} type="url" />
        </div>
      </div>
      <StepFoot onSave={submit} onSkip={next} saving={saving} />
    </>
  );
}
