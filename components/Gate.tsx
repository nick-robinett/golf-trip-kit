"use client";

import { useState } from "react";
import Backdrop, { Flag } from "@/components/Backdrop";

// Shown in place of the trip when it has a passcode this device hasn't entered yet.
// onEnter saves the code and reloads; it resolves false if the code was wrong.
export default function Gate({ onEnter }: { onEnter: (code: string) => Promise<boolean> }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <>
      <Backdrop photo="hills" only deep />
      <div className="flow">
        <form
          className="scene"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!code.trim()) {
              setError("Enter the passcode to continue.");
              return;
            }
            setBusy(true);
            const ok = await onEnter(code.trim());
            setBusy(false);
            if (!ok) setError("That passcode didn't work. Check it and try again.");
          }}
        >
          <p className="eyebrow"><Flag />Private trip</p>
          <h1>Enter the <em>passcode.</em></h1>
          <p className="lede">It came with your invite.</p>
          <div className="controls">
            <input
              className="field-input"
              value={code}
              onChange={(e) => { setCode(e.target.value); setError(""); }}
              placeholder="Passcode"
              maxLength={40}
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              aria-label="Trip passcode"
            />
            {error && <p className="error">{error}</p>}
            <div className="nav"><button className="btn" type="submit" disabled={busy}>{busy ? "Checking…" : "Enter"}</button></div>
          </div>
        </form>
        <p className="credit">Photo: Larry D. Moore, CC BY 4.0, via Wikimedia Commons.</p>
      </div>
    </>
  );
}
