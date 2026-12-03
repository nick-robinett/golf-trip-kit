"use client";

import { useState } from "react";
import { StepFoot, Text } from "@/components/setup/parts";
import type { StepProps } from "@/components/setup/types";
import { DEFAULT_SETTINGS } from "@/lib/settings";

// Step 1: what the trip is called. Also sets the Clubhouse's big title (the place) and the line above it.
export default function NamesStep({ s, trip, save, next, saving, fail }: StepProps) {
  const [site, setSite] = useState(() => {
    const d = DEFAULT_SETTINGS.site;
    // First time through: starter words like "the organizer" become empty boxes with examples in them.
    const blank = (k: "name" | "place" | "organizer") => ("site" in trip.settings || s.site[k] !== d[k] ? s.site[k] : "");
    return {
      ...s.site, name: blank("name"), place: blank("place"), organizer: blank("organizer"),
      url: s.site.url.includes("localhost") && typeof window !== "undefined" ? window.location.origin : s.site.url,
    };
  });
  const set = (k: keyof typeof site) => (v: string) => setSite({ ...site, [k]: v });

  const submit = async () => {
    const clean = Object.fromEntries(Object.entries(site).map(([k, v]) => [k, v.trim()])) as typeof site;
    if (!clean.name || !clean.place) return fail("Add the trip's name and where you're going.");
    if (!clean.organizer) return fail("Add your first name, so golfers know who to ask.");
    try { new URL(clean.url); } catch { return fail("The site address should look like https://your-trip.vercel.app"); }
    const ok = await save({ site: clean }, { name: clean.place.slice(0, 80), tagline: `${clean.name} · ${clean.year}`.slice(0, 80) });
    if (ok) next();
  };

  return (
    <>
      <p className="setup-lede">The basics. These show on every page, in the browser tab and when the link is texted.</p>
      <div className="desk-form">
        <Text label="Trip name" value={site.name} onChange={set("name")} placeholder="e.g. The Desert Classic" max={40} />
        <Text label="Where you're going" value={site.place} onChange={set("place")} placeholder="e.g. Scottsdale, Arizona" max={60} hint="The big title on the Clubhouse." />
        <div className="desk-form-row">
          <Text label="Year" value={site.year} onChange={set("year")} placeholder="2027" max={12} />
          <Text label="Your first name" value={site.organizer} onChange={set("organizer")} placeholder="e.g. Alex" max={30} />
        </div>
        <Text label="What everyone calls where you stay" value={site.house} onChange={set("house")} placeholder="e.g. the lake house" max={40} hint={'Used in sentences like "arrive at the lake house". Start with a small letter.'} />
        <Text label="The team trophy" value={site.cup} onChange={set("cup")} placeholder="e.g. The Desert Cup" max={40} />
        <details className="desk-details">
          <summary>Site address</summary>
          <Text label="Your site's address" value={site.url} onChange={set("url")} placeholder="https://your-trip.vercel.app" max={200} type="url" hint="Used for link previews. This page's address is filled in for you." />
        </details>
      </div>
      <StepFoot onSave={submit} saving={saving} />
    </>
  );
}
