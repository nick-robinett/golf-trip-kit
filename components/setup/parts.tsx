"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Backdrop, { Flag } from "@/components/Backdrop";
import { supabase } from "@/lib/supabase";
import { estimateDrive, findAddress, parseLatLon } from "@/lib/setup";

export type Auth = "checking" | "signed-out" | "not-admin" | "admin";

// Signs the organizer in the same way as the Trip desk: an emailed link, and the first person to sign in
// on a new site becomes the organizer (claim_admin).
export function useOrganizer(skip: boolean) {
  const [auth, setAuth] = useState<Auth>("checking");
  useEffect(() => {
    if (skip) { setAuth("admin"); return; }
    const check = async (signedIn: boolean) => {
      if (!signedIn) { setAuth("signed-out"); return; }
      const { data } = await supabase.rpc("claim_admin");
      setAuth(data === true ? "admin" : "not-admin");
    };
    supabase.auth.getSession().then(({ data }) => check(!!data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") window.setTimeout(() => check(!!session), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [skip]);
  return auth;
}

// How the organizer gets in. On a new site (no organizer yet) they make a login with a password right here;
// after that they sign in with it. Email links are the fallback (forgot the password, or a hand setup without
// the secret key), and only work once Supabase knows the site's address (README).
type Mode = "loading" | "create" | "password" | "link";

export function SignIn({ auth, back, title = "Set up your trip" }: { auth: Auth; back: string; title?: string }) {
  const [mode, setMode] = useState<Mode>("loading");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/organizer", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { create: boolean; organizer: boolean | null }) => setMode(!d.create ? "link" : d.organizer ? "password" : "create"))
      .catch(() => setMode("link"));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const addr = email.trim();
    if (!addr) { setError("Enter your email address."); return; }
    setBusy(true);
    try {
      if (mode === "link") {
        const { error } = await supabase.auth.signInWithOtp({ email: addr, options: { emailRedirectTo: `${window.location.origin}${back}` } });
        if (error) setError(error.message); else setSent(true);
        return;
      }
      if (password.length < 8) { setError("Use at least 8 characters for the password."); return; }
      if (mode === "create") {
        const res = await fetch("/api/organizer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: addr, password }) });
        const out = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(out.error ?? "Couldn't make the login. Try again.");
          if (res.status === 409) setMode("password");
          return;
        }
      }
      const { error } = await supabase.auth.signInWithPassword({ email: addr, password });
      if (error) setError(mode === "create" ? error.message : "That email and password don't match.");
      // Signed in: useOrganizer hears it, claims the trip if nobody has, and the page opens.
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Backdrop photo="scene" only deep />
      <div className="admin">
        <p className="eyebrow"><Flag />Organizer</p>
        <h1>{mode === "create" ? "Set up your trip" : title}</h1>
        {auth === "not-admin" ? (
          <>
            <p className="note">This account isn&apos;t the trip organizer.</p>
            <div className="nav"><button className="btn ghost" onClick={() => supabase.auth.signOut({ scope: "local" })}>Sign out</button></div>
          </>
        ) : mode === "loading" ? (
          <p className="note">One moment…</p>
        ) : sent ? (
          <p className="note">Check your email for the sign-in link, then open it on this device.</p>
        ) : (
          <>
            <p className="note">
              {mode === "create" ? "You're the first one here, so you run the trip. Enter your email and choose a password. You'll use them to get back in from any device."
                : mode === "password" ? "Sign in with the email and password you made when you set up the trip."
                : "Sign in with your email. On a new site, the first person to sign in runs the trip."}
            </p>
            <form className="form panel" onSubmit={submit}>
              <label>
                Email
                <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" autoComplete="email" />
              </label>
              {mode !== "link" && (
                <label>
                  {mode === "create" ? "Choose a password" : "Password"}
                  <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === "create" ? "At least 8 characters" : ""} autoComplete={mode === "create" ? "new-password" : "current-password"} />
                </label>
              )}
              <button className="btn small" type="submit" disabled={busy}>
                {busy ? "One moment…" : mode === "create" ? "Start setting up" : mode === "password" ? "Sign in" : "Email me a sign-in link"}
              </button>
            </form>
            {mode === "password" && (
              <p className="note">Forgot it? <button type="button" className="desk-link" onClick={() => { setError(""); setMode("link"); }}>Email me a sign-in link instead</button></p>
            )}
          </>
        )}
        {error && <p className="error">{error}</p>}
        <p className="note" style={{ marginTop: 24 }}><Link href="/">Back to the trip</Link></p>
      </div>
    </>
  );
}

// Text input that keeps its own text while typing and hands back the trimmed value.
export function Text({ label, value, onChange, placeholder, max = 80, hint, type = "text" }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; max?: number; hint?: string; type?: string;
}) {
  return (
    <label>
      {label}
      <input className="desk-input" type={type} value={value} placeholder={placeholder} maxLength={max} onChange={(e) => onChange(e.target.value)} />
      {hint && <small className="setup-hint">{hint}</small>}
    </label>
  );
}

export function Num({ label, value, onChange, min, max, step = 1, hint }: {
  label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; hint?: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => { if (Number(text) !== value) setText(String(value)); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <label>
      {label}
      <input className="desk-input" type="number" inputMode="decimal" min={min} max={max} step={step} value={text}
        onChange={(e) => { setText(e.target.value); const n = Number(e.target.value); if (e.target.value !== "" && Number.isFinite(n)) onChange(n); }} />
      {hint && <small className="setup-hint">{hint}</small>}
    </label>
  );
}

// Where something is: type an address and tap Find, or paste coordinates or a map link.
export function SpotPicker({ lat, lon, onPick, from }: {
  lat: number; lon: number; onPick: (p: { lat: number; lon: number; miles?: number; minutes?: number }) => void; from?: { lat: number; lon: number };
}) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const set = lat !== 0 || lon !== 0;
  const find = async () => {
    if (!q.trim()) return;
    setNote("");
    const pasted = parseLatLon(q);
    let hit: { lat: number; lon: number; label?: string } | null = pasted;
    if (!hit) {
      setBusy(true);
      try { hit = await findAddress(q.trim()); } catch { hit = null; }
      setBusy(false);
    }
    if (!hit) { setNote("Couldn't find that. Try a fuller address, or paste the numbers from Google Maps (right-click the spot)."); return; }
    onPick({ lat: hit.lat, lon: hit.lon, ...(from ? estimateDrive(from, hit) : {}) });
    setNote(hit.label ? `Found: ${hit.label}` : "Spot set.");
    setQ("");
  };
  return (
    <div className="setup-spot">
      <span className="setup-spot-label">Location {set ? <b>{lat.toFixed(4)}, {lon.toFixed(4)}</b> : <em>not set yet</em>}</span>
      <div className="desk-inline">
        <input className="desk-input" value={q} placeholder="Address, or paste a map link" onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); find(); } }} aria-label="Address or map link" />
        <button type="button" className="desk-btn" disabled={busy} onClick={find}>{busy ? "Finding…" : "Find"}</button>
      </div>
      {note && <small className="setup-hint">{note}</small>}
    </div>
  );
}

// The bottom of each step: save and go on, or skip it for now.
export function StepFoot({ onSave, onSkip, saving, saveLabel = "Save and continue" }: {
  onSave: () => void; onSkip?: () => void; saving: boolean; saveLabel?: string;
}) {
  return (
    <div className="setup-foot">
      {onSkip && <button type="button" className="desk-btn" onClick={onSkip}>Skip for now</button>}
      <button type="button" className="desk-btn solid" disabled={saving} onClick={onSave}>{saving ? "Saving…" : saveLabel}</button>
    </div>
  );
}

// Move an item up or down in a list.
export const move = <T,>(list: T[], i: number, by: -1 | 1): T[] => {
  const j = i + by;
  if (j < 0 || j >= list.length) return list;
  const out = [...list];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
};
