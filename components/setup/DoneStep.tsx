"use client";

import Link from "next/link";
import { useState } from "react";
import { STEPS, type StepId } from "@/lib/setup";
import type { StepProps } from "@/components/setup/types";

// Which saved sections each step fills, so the summary can show what's done.
const FILLS: Partial<Record<StepId, string[]>> = {
  names: ["site"], look: ["theme"], schedule: ["rounds"], courses: ["courses"], map: ["origin", "places"], lodging: ["lodging"],
};

// The end: what's set, and the links to send and to run the trip.
export default function DoneStep({ trip, windows, go }: StepProps & { go: (id: StepId) => void }) {
  const [copied, setCopied] = useState(false);
  const invite = typeof window === "undefined" ? "/welcome" : `${window.location.origin}/welcome`;
  const isDone = (id: StepId) => (id === "group" ? windows.length > 0 : (FILLS[id] ?? []).every((k) => k in trip.settings));
  const copy = async () => {
    try { await navigator.clipboard.writeText(invite); setCopied(true); } catch { window.prompt("Copy this", invite); }
  };
  return (
    <>
      <p className="setup-lede">That&apos;s it. Anything you skipped still shows the starter details, and you can change any of it from the Trip desk.</p>
      <ul className="desk-list">
        {STEPS.filter((st) => st.id !== "done").map((st) => (
          <li key={st.id} className="desk-row">
            <div className="desk-row-top">
              <span className={isDone(st.id) ? "setup-done on" : "setup-done"} aria-hidden="true">{isDone(st.id) ? "✓" : ""}</span>
              <span className="desk-name">{st.label}</span>
              <button type="button" className="desk-link" onClick={() => go(st.id)}>{isDone(st.id) ? "Change" : "Set up"}</button>
            </div>
          </li>
        ))}
      </ul>
      <h3 className="setup-sub">Next</h3>
      <ol className="setup-next">
        <li>You&apos;re on the trip already. Tap the dates that work for you at <Link href="/welcome">/welcome</Link>.</li>
        <li>Send the group this link: <button type="button" className="desk-link" onClick={copy}>{copied ? "Copied" : "Copy the invite link"}</button></li>
        <li>Run the rest from the <Link href="/admin">Trip desk</Link>: costs, the deposit, booking and teams.</li>
      </ol>
      <div className="setup-foot">
        <Link className="desk-btn" href="/">See the site</Link>
        <Link className="desk-btn solid" href="/admin">Go to the Trip desk</Link>
      </div>
    </>
  );
}
