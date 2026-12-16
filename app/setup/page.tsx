"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/Brand";
import { ExitIcon } from "@/components/DeskIcons";
import { SignIn, useOrganizer } from "@/components/setup/parts";
import NamesStep from "@/components/setup/NamesStep";
import LookStep from "@/components/setup/LookStep";
import GroupStep from "@/components/setup/GroupStep";
import ScheduleStep from "@/components/setup/ScheduleStep";
import CoursesStep from "@/components/setup/CoursesStep";
import LodgingStep from "@/components/setup/LodgingStep";
import DoneStep from "@/components/setup/DoneStep";
import type { Sections, StepProps, TripRow } from "@/components/setup/types";
import { supabase } from "@/lib/supabase";
import { mergeSettings } from "@/lib/settings";
import { STEPS, type StepId } from "@/lib/setup";
import { TRIP_SLUG, type DateWindow } from "@/lib/board";

// The setup wizard: a few short steps that fill in the trip's names, look, dates, schedule, scorecards, map and
// lodging. Each step saves on its own (to trips.settings and the trip row), so you can stop and come back.
// The Trip desk links to each step to change it later. /setup?step=courses opens a step directly.
export default function Setup() {
  const [preview, setPreview] = useState<boolean | null>(null);
  useEffect(() => {
    // Local-only preview with sample data (/setup?preview): nothing is saved. Off in production builds.
    setPreview(process.env.NODE_ENV !== "production" && new URLSearchParams(window.location.search).has("preview"));
  }, []);
  if (preview === null) return <div className="loading">One moment…</div>;
  return <Wizard preview={preview} />;
}

function Wizard({ preview }: { preview: boolean }) {
  const auth = useOrganizer(preview);
  const [trip, setTrip] = useState<TripRow | null>(null);
  const router = useRouter();
  const [windows, setWindows] = useState<DateWindow[]>([]);
  const [step, setStep] = useState<StepId>("names");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const top = useRef<HTMLDivElement>(null);
  const errorBox = useRef<HTMLParagraphElement>(null);
  // A problem shows at the top of the step, so bring it into view (the save button is at the bottom).
  useEffect(() => { if (error) errorBox.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }, [error]);

  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get("step");
    if (STEPS.some((st) => st.id === want)) setStep(want as StepId);
  }, []);

  const say = (text: string) => { setToast(text); window.setTimeout(() => setToast(""), 2500); };

  const load = useCallback(async () => {
    if (preview) {
      setTrip((t) => t ?? { id: "preview", name: "Your destination", tagline: "Our Golf Trip · 2027", max_golfers: 12, min_golfers: 8, locked_window_id: null, settings: {} });
      setWindows((w) => (w.length ? w : [{ id: "w1", start_date: "2027-04-08", end_date: "2027-04-11" } as DateWindow]));
      return;
    }
    const t = await supabase.from("trips").select("id, name, tagline, max_golfers, min_golfers, locked_window_id, settings").eq("slug", TRIP_SLUG).single();
    if (t.error || !t.data) { setError(t.error?.message || "Couldn't load the trip. Has the database been set up?"); return; }
    const w = await supabase.from("date_windows").select("*").eq("trip_id", t.data.id).order("start_date");
    setTrip(t.data as TripRow);
    setWindows((w.data as DateWindow[]) ?? []);
  }, [preview]);
  useEffect(() => { if (auth === "admin") load(); }, [auth, load]);

  const go = (id: StepId) => {
    setError("");
    setStep(id);
    window.history.replaceState(null, "", id === "names" ? "/setup" + (preview ? "?preview" : "") : `/setup?step=${id}${preview ? "&preview" : ""}`);
    top.current?.scrollIntoView({ block: "start" });
  };
  const nextStep = () => go(STEPS[Math.min(STEPS.findIndex((st) => st.id === step) + 1, STEPS.length - 1)].id);

  // Tells the site to show the new setup now rather than within the minute (organizer only; see app/api/refresh).
  const refreshSite = async () => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) await fetch("/api/refresh", { method: "POST", headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
    // The setup is read once when the site opens (the layout), so refresh it in this tab too: otherwise
    // going back to the Clubhouse without a reload still shows the "New site" banner and the old names.
    router.refresh();
  };

  const buildMap = async () => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) fetch("/api/map", { method: "POST", headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
  };

  const save: StepProps["save"] = async (patch: Partial<Sections>, cols = {}) => {
    if (!trip) return false;
    setError("");
    setSaving(true);
    let settings = { ...trip.settings, ...patch };
    if (!preview) {
      // Start from what's saved right now (the map is filled in by the server in the background), then this step.
      const fresh = await supabase.from("trips").select("settings").eq("id", trip.id).single();
      if (!fresh.error && fresh.data) settings = { ...((fresh.data.settings as Record<string, unknown>) ?? {}), ...patch };
      const { error } = await supabase.from("trips").update({ settings, ...cols }).eq("id", trip.id);
      if (error) {
        setSaving(false);
        setError(error.message.includes("trips_settings_check") ? "That's too much to save in one go. Try fewer photos, places or courses." : error.message);
        return false;
      }
      await refreshSite();
      // The trip's place, scorecards and schedule decide the Area map, so rebuild it (in the background).
      if ("site" in patch || "courses" in patch || "rounds" in patch) buildMap();
    }
    setTrip({ ...trip, ...cols, settings } as TripRow);
    setSaving(false);
    say(preview ? "Saved (preview only)" : "Saved");
    return true;
  };

  const run: StepProps["run"] = async (change, done) => {
    setError("");
    if (preview) { say(done + " (preview only)"); return true; }
    const { error } = await change;
    if (error) { setError(error.message); return false; }
    say(done);
    await load();
    await refreshSite();
    return true;
  };

  if (auth === "checking") return <div className="loading">One moment…</div>;
  if (auth !== "admin") return <SignIn auth={auth} back="/setup" />;

  const s = mergeSettings(trip?.settings);
  const at = STEPS.findIndex((st) => st.id === step);
  const props: StepProps = { s, trip: trip!, windows, save, run, next: nextStep, saving, fail: setError, preview };

  return (
    <div className="desk setup" ref={top}>
      <header className="desk-bar">
        <Link href="/" className="logo-link" aria-label="See the site"><Badge size={30} /></Link>
        <div className="desk-bar-title">
          <span className="desk-eyebrow">Organizer{preview ? " · preview" : ""}</span>
          <span className="desk-title">Trip setup</span>
        </div>
        <div className="desk-tools">
          <Link className="desk-btn" href="/admin">Trip desk</Link>
          {!preview && <button className="desk-icon" aria-label="Sign out on this device" title="Sign out on this device" onClick={() => supabase.auth.signOut({ scope: "local" })}><ExitIcon /></button>}
        </div>
      </header>

      <main className="desk-main">
        <nav className="setup-steps" aria-label="Setup steps">
          {STEPS.map((st, i) => (
            <button key={st.id} type="button" className={`setup-step${i === at ? " on" : ""}${i < at ? " past" : ""}`} aria-current={i === at ? "step" : undefined} onClick={() => go(st.id)}>
              <span>{i + 1}</span>{st.label}
            </button>
          ))}
        </nav>
        <p className="setup-count">Step {at + 1} of {STEPS.length}</p>
        {step !== "done" && <p className="setup-later">Each step saves on its own. Skip anything you don&apos;t know yet: you can change all of it later from the Trip desk.</p>}
        <h1 className="setup-title">{STEPS[at].label}</h1>
        {error && <p className="error" role="alert" ref={errorBox}>{error}</p>}
        {!trip ? (
          <p className="desk-empty">{error ? "" : "Loading your trip…"}</p>
        ) : (
          // Keyed by step so each opens with the latest saved values.
          <div key={step}>
            {step === "names" && <NamesStep {...props} />}
            {step === "look" && <LookStep {...props} />}
            {step === "group" && <GroupStep {...props} />}
            {step === "schedule" && <ScheduleStep {...props} />}
            {step === "courses" && <CoursesStep {...props} />}
            {step === "lodging" && <LodgingStep {...props} />}
            {step === "done" && <DoneStep {...props} go={go} />}
          </div>
        )}
      </main>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
