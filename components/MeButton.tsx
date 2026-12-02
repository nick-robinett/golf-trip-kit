"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { initials, type Viewer } from "@/lib/board";
import { loadViewer } from "@/lib/viewer";

// The Profile button in the top bar of every page. Golfers get their own initials on a golf ball;
// the organizer gets theirs too once linked (else a plain icon that opens the golfer picker).
// A gold dot means the profile still has something the group needs.
export default function MeButton() {
  const [viewer, setViewer] = useState<Viewer>({ kind: "none" });

  useEffect(() => {
    loadViewer().then(setViewer);
  }, []);

  if (viewer.kind === "none") return null;
  const me = viewer.me;
  const missing = false; // profile is optional for now: no nudge
  const href = viewer.kind === "organizer" && me ? `/profile?g=${me.id}` : "/profile";

  return (
    <Link href={href} className="me-btn" aria-label={missing ? "My profile (needs a few details)" : "My profile"} title="My profile">
      <span className="me-ball">
        {me ? initials(me.name) : (
          <svg viewBox="0 0 20 20" aria-hidden="true" width="16" height="16">
            <circle cx="10" cy="7" r="3.4" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M3.5 17c1-3.4 3.6-5 6.5-5s5.5 1.6 6.5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        )}
      </span>
      <span className="me-label">Profile</span>
      {missing && <i className="me-dot" aria-hidden="true" />}
    </Link>
  );
}
