"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Backdrop, { Flag } from "@/components/Backdrop";
import HelpButton from "@/components/HelpButton";
import { supabase } from "@/lib/supabase";
import { ARRIVALS, arrivalLabel, TRIP_SLUG, getPasscode, getToken, initials, shortName, splitName, type Board, type GolfDetails, type Me, type Profile, type Viewer } from "@/lib/board";
import { loadViewer } from "@/lib/viewer";
import { useSettings } from "@/components/Settings";

// Profiles: kept by each golfer, used everywhere (handicap and game for the Cup, phone,
// how they're getting there). Nothing on it is required. Three ways in:
//  - your own profile (edit)
//  - the organizer, who can pick any golfer and edit theirs (/profile?g=<id>)
//  - anyone looking at another golfer (read-only: no phone)

const TRAVEL: { id: NonNullable<Profile["travel"]>; label: string }[] = [
  { id: "driving", label: "Driving" },
  { id: "need_ride", label: "Need a ride" },
  { id: "flying", label: "Flying in" },
];
const TRAVEL_LABEL: Record<string, string> = { driving: "Driving", need_ride: "Needs a ride", flying: "Flying in" };

// Golf choices: tap to pick, tap again to clear.
const STRENGTH = [{ id: "driving", label: "Driving" }, { id: "irons", label: "Irons" }, { id: "short_game", label: "Short game" }, { id: "putting", label: "Putting" }];
const CLUBS = [{ id: "bringing", label: "Bringing mine" }, { id: "renting", label: "Renting" }];
const HAND = [{ id: "right", label: "Right-handed" }, { id: "left", label: "Left-handed" }];
const LABEL: Record<string, string> = Object.fromEntries([...STRENGTH, ...CLUBS, ...HAND].map((o) => [o.id, o.label]));

type Form = {
  ghin: string; handicap_index: string; phone: string; arrival: string; travel: string;
  usual_score: string; strength: string; clubs: string; hand: string;
  car: string; car_color: string; plate: string; plate_state: string;
};
const EMPTY: Form = { ghin: "", handicap_index: "", phone: "", arrival: "", travel: "", usual_score: "", strength: "", clubs: "", hand: "", car: "", car_color: "", plate: "", plate_state: "" };
type Public = { id: string; name: string; status: string; handicap_index: number | null; handicap_source: string | null; has_ghin: boolean | null; travel: string | null; arrival: string | null; golf?: GolfDetails | null };

// A row of tap-to-pick buttons for one golf choice.
function Pick({ options, value, onPick, cols }: { options: { id: string; label: string }[]; value: string; onPick: (v: string) => void; cols?: number }) {
  return (
    <div className="seg" style={cols ? { gridTemplateColumns: `repeat(${cols}, 1fr)` } : undefined}>
      {options.map((o) => (
        <button type="button" key={o.id} className={value === o.id ? "picked" : ""} aria-pressed={value === o.id}
          onClick={() => onPick(value === o.id ? "" : o.id)}>{o.label}</button>
      ))}
    </div>
  );
}

type Mode =
  | { kind: "loading" }
  | { kind: "nobody" }
  | { kind: "edit"; target: Me; by: "self" | "organizer"; mine: boolean }
  | { kind: "view"; pub: Public }
  | { kind: "picker"; golfers: Board["golfers"]; linked: string | null };

// Handicaps top out at 20 for the trip (the database holds the same line).
const MAX_HCP = 20;
const hcpText = (n: number) => (n < 0 ? `+${Math.abs(n)}` : String(n));

export default function ProfilePage() {
  const { site: SITE } = useSettings();
  const [mode, setMode] = useState<Mode>({ kind: "loading" });
  const [form, setForm] = useState<Form>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // A quick "saved" note that fades on its own; the form stays put.
  const [toast, setToast] = useState("");
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const fill = (p: Profile | null | undefined) =>
    setForm(p ? {
      ghin: p.ghin ?? "",
      handicap_index: p.handicap_index === null ? "" : hcpText(Number(p.handicap_index)),
      phone: p.phone ?? "",
      arrival: p.arrival ?? "",
      travel: p.travel ?? "",
      usual_score: p.golf?.usual_score ? String(p.golf.usual_score) : "",
      car: p.vehicle?.car ?? "",
      car_color: p.vehicle?.color ?? "",
      plate: p.vehicle?.plate ?? "",
      plate_state: p.vehicle?.plate_state ?? "",
      strength: p.golf?.strength ?? "",
      clubs: p.golf?.clubs ?? "",
      hand: p.golf?.hand ?? "",
    } : EMPTY);

  const load = useCallback(async () => {
    setMode({ kind: "loading" });
    const q = new URLSearchParams(window.location.search);
    const g = q.get("g");
    const viewer: Viewer = await loadViewer();

    const showPublic = async (id: string) => {
      const { data } = await supabase.rpc("get_public_profile", { p_slug: TRIP_SLUG, p_golfer_id: id, p_passcode: getPasscode() });
      setMode(data ? { kind: "view", pub: data as Public } : { kind: "nobody" });
    };

    if (viewer.kind === "golfer") {
      if (!g || g === viewer.me.id) { fill(viewer.me.profile); setMode({ kind: "edit", target: viewer.me, by: "self", mine: true }); return; }
      await showPublic(g);
      return;
    }
    if (viewer.kind === "organizer") {
      if (g) {
        const { data } = await supabase.rpc("admin_get_golfer", { p_golfer_id: g });
        const target = data as Me | null;
        if (!target) { setMode({ kind: "nobody" }); return; }
        fill(target.profile);
        setMode({ kind: "edit", target, by: "organizer", mine: viewer.me?.id === target.id });
        return;
      }
      // Your own profile first (the organizer is on the trip too); everyone else's from "All profiles".
      if (viewer.me && !q.has("all")) {
        const { data } = await supabase.rpc("admin_get_golfer", { p_golfer_id: viewer.me.id });
        const target = data as Me | null;
        if (target) { fill(target.profile); setMode({ kind: "edit", target, by: "organizer", mine: true }); return; }
      }
      const { data } = await supabase.rpc("get_board", { p_slug: TRIP_SLUG, p_passcode: null });
      const board = data as Board | null;
      setMode({ kind: "picker", golfers: board?.golfers ?? [], linked: viewer.me?.id ?? null });
      return;
    }
    if (g) { await showPublic(g); return; }
    setMode({ kind: "nobody" });
  }, []);

  useEffect(() => { load(); }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (mode.kind !== "edit") return;
    setSaving(true);
    setError("");
    const { error } = mode.by === "organizer"
      ? await supabase.rpc("admin_save_profile", { p_golfer_id: mode.target.id, p_profile: form })
      : await supabase.rpc("save_profile", { p_slug: TRIP_SLUG, p_token: getToken(), p_passcode: getPasscode(), p_profile: form });
    setSaving(false);
    if (error) { setError(error.message || "That didn't save. Try again."); return; }
    setToast(mode.by === "organizer" && !mode.mine ? `${shortName(mode.target.name)}'s profile saved` : "Profile saved");
  }

  async function linkMe(id: string) {
    const { error } = await supabase.rpc("set_admin_golfer", { p_golfer_id: id });
    if (error) { setError(error.message); return; }
    load();
  }

  const set = (k: keyof Form, v: string) => { setForm((f) => ({ ...f, [k]: v })); setError(""); };

  return (
    <>
      <Backdrop photo="tee" deep />
      <div className="flow">
        <div className="dots">
          <HelpButton />
          <Link href="/">Close</Link>
        </div>

        {mode.kind === "loading" && <div className="loading">One moment…</div>}

        {mode.kind === "nobody" && (
          <div className="scene">
            <p className="eyebrow"><Flag />Profiles</p>
            <h1>Join the trip <em>first.</em></h1>
            <p className="lede">Your profile belongs to your spot on the trip. Add your name, then come back here.</p>
            <div className="nav"><Link className="btn" href="/welcome">Join the trip</Link></div>
          </div>
        )}

        {mode.kind === "picker" && (
          <div className="scene profile">
            <p className="eyebrow"><Flag />Organizer</p>
            <h1>Golfer <em>profiles</em></h1>
            <p className="lede">Pick anyone to see or fix their profile.{mode.linked ? "" : " Tap “This is me” on your own name so the Profile button opens yours."}</p>
            <ul className="pick-list">
              {mode.golfers.map((g) => (
                <li key={g.id} className="pick-row panel">
                  {/* A full page load: the profile reads the address once when it opens. */}
                  <a href={`/profile?g=${g.id}`} className="pick-link">
                    <span className="me-ball big">{initials(g.name)}</span>
                    <span className="pick-name">{g.name}{mode.linked === g.id && <em className="pick-you">You</em>}</span>
                  </a>
                  {mode.linked !== g.id && <button className="btn small ghost" onClick={() => linkMe(g.id)}>This is me</button>}
                </li>
              ))}
            </ul>
            {error && <p className="error">{error}</p>}
          </div>
        )}

        {mode.kind === "view" && (
          <div className="scene profile">
            <p className="eyebrow"><Flag />On the trip</p>
            <h1>{splitName(mode.pub.name).first} <em>{splitName(mode.pub.name).last}</em></h1>
            {(() => {
              // Only what they've filled in; nothing here is required, so blanks just don't show.
              const pub = mode.pub;
              const g = pub.golf ?? {};
              const rows: [string, React.ReactNode][] = [];
              if (pub.handicap_index !== null) rows.push(["Handicap", <>{hcpText(Number(pub.handicap_index))}{!pub.has_ghin && <span className="hcp-star" title="Self-reported">*</span>}</>]);
              if (g.usual_score) rows.push(["Usual score", g.usual_score]);
              if (g.strength) rows.push(["Strength", LABEL[g.strength]]);
              if (pub.travel || pub.arrival) rows.push(["Getting there", [pub.travel ? TRAVEL_LABEL[pub.travel] : "", arrivalLabel(pub.arrival)].filter(Boolean).join(" · ")]);
              return rows.length
                ? <dl className="pub-rows panel">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
                : <p className="lede">Ready for the trip. More about their game soon.</p>;
            })()}
            {mode.pub.handicap_index !== null && !mode.pub.has_ghin && <p className="profile-hint">* Self-reported. No GHIN number on file.</p>}
            <div className="nav"><Link className="btn" href="/">Back to the trip</Link></div>
          </div>
        )}

        {mode.kind === "edit" && (
          <form className="scene profile" onSubmit={save}>
            <p className="eyebrow"><Flag />{mode.by === "organizer" && !mode.mine ? "Organizer editing" : "Your profile"}</p>
            <h1>{mode.mine ? <>The basics, <em>{splitName(mode.target.name).first}.</em></> : <>{splitName(mode.target.name).first}&apos;s <em>profile</em></>}</h1>
            <p className="lede">
              {mode.mine
                ? "Kept by you, used all trip: your handicap and game for the Cup, a phone for tee times, and how you're getting there."
                : `Fix anything for ${splitName(mode.target.name).first}. They can still edit it themselves.`}
            </p>
            {mode.by === "organizer" && <p className="profile-all"><a href="/profile?all">{mode.mine ? "Organizer: see everyone's profiles →" : "← All profiles"}</a></p>}

            <p className="group-label">Handicap</p>
            <div className="profile-pair">
              <label className="profile-field">
                <span>GHIN number</span>
                <input className="field-input" inputMode="numeric" autoComplete="off" value={form.ghin} placeholder="e.g. 1234567" maxLength={12}
                  onChange={(e) => set("ghin", e.target.value)} />
              </label>
              <label className="profile-field">
                <span>Handicap index</span>
                <input className="field-input" inputMode="decimal" autoComplete="off" value={form.handicap_index} placeholder="e.g. 12.4" maxLength={5}
                  onChange={(e) => set("handicap_index", e.target.value)}
                  onBlur={() => { if (Number(form.handicap_index.replace("+", "-")) > MAX_HCP) set("handicap_index", String(MAX_HCP)); }} />
              </label>
            </div>
            <p className="profile-hint">
              {form.ghin
                ? "GHIN number saved. Enter your current index too; it doesn't update from GHIN automatically yet."
                : "No GHIN? Enter a best guess. It shows with an asterisk as self-reported."}
              {` Handicaps top out at ${MAX_HCP} for the trip, so anything higher plays as ${MAX_HCP}.`}
            </p>

            <p className="group-label">Your game</p>
            <label className="profile-field">
              <span>Usual 18-hole score</span>
              <input className="field-input" inputMode="numeric" autoComplete="off" value={form.usual_score} placeholder="e.g. 92" maxLength={3}
                onChange={(e) => set("usual_score", e.target.value.replace(/\D/g, ""))} />
            </label>
            <p className="profile-sub">Best part of your game</p>
            <Pick options={STRENGTH} value={form.strength} onPick={(v) => set("strength", v)} cols={2} />
            <p className="profile-hint">Helps captains build balanced scramble teams.</p>

            <p className="group-label">Clubs</p>
            <Pick options={CLUBS} value={form.clubs} onPick={(v) => set("clubs", v)} cols={2} />
            <div className="profile-gap" />
            <Pick options={HAND} value={form.hand} onPick={(v) => set("hand", v)} cols={2} />


            <p className="group-label">Phone</p>
            <input className="field-input" type="tel" autoComplete={mode.mine ? "tel" : "off"} value={form.phone} placeholder="For tee times and day-of changes" maxLength={20}
              onChange={(e) => set("phone", e.target.value)} />

            <p className="group-label">Getting there</p>
            <div className="seg">
              {TRAVEL.map((t) => (
                <button type="button" key={t.id} className={form.travel === t.id ? "picked" : ""} aria-pressed={form.travel === t.id}
                  onClick={() => set("travel", form.travel === t.id ? "" : t.id)}>{t.label}</button>
              ))}
            </div>
            <p className="profile-sub">Getting to {SITE.house} on arrival day</p>
            <Pick options={ARRIVALS.map((a) => ({ id: a.id, label: a.label }))} value={form.arrival} onPick={(v) => set("arrival", v)} cols={2} />
            <p className="profile-hint">Check-in is 4 PM. Your best guess helps count who&apos;s in for the welcome scramble, which tees off around 5:30 if we&apos;re all in by 5.</p>
            {form.travel === "driving" && (
              <div className="profile-vehicle">
                <p className="profile-sub">Your vehicle</p>
                <div className="profile-pair">
                  <label className="profile-field">
                    <span>Make and model</span>
                    <input className="field-input" autoComplete="off" value={form.car} placeholder="e.g. Tahoe" maxLength={40}
                      onChange={(e) => set("car", e.target.value)} />
                  </label>
                  <label className="profile-field">
                    <span>Color</span>
                    <input className="field-input" autoComplete="off" value={form.car_color} placeholder="e.g. Silver" maxLength={20}
                      onChange={(e) => set("car_color", e.target.value)} />
                  </label>
                </div>
                <div className="profile-pair plate">
                  <label className="profile-field">
                    <span>License plate</span>
                    <input className="field-input" autoComplete="off" autoCapitalize="characters" value={form.plate} placeholder="e.g. ABC 1234" maxLength={10}
                      onChange={(e) => set("plate", e.target.value.toUpperCase())} />
                  </label>
                  <label className="profile-field">
                    <span>State</span>
                    <input className="field-input" autoComplete="off" autoCapitalize="characters" value={form.plate_state} placeholder="TX" maxLength={2}
                      onChange={(e) => set("plate_state", e.target.value.replace(/[^a-z]/gi, "").toUpperCase())} />
                  </label>
                </div>
                <p className="profile-hint">Optional. Handy if the place is gated or parking is tight. Only {SITE.organizer} sees this.</p>
              </div>
            )}

            {error && <p className="error">{error}</p>}
            <div className="nav">
              <Link className="btn ghost" href={mode.by === "organizer" && !mode.mine ? "/profile" : "/"}>{mode.by === "organizer" && !mode.mine ? "All golfers" : "Back to the trip"}</Link>
              <button className="btn" type="submit" disabled={saving}>{saving ? "Saving…" : "Save profile"}</button>
            </div>
          </form>
        )}
      </div>
      {toast && <div className="toast" role="status">{toast} ✓</div>}
    </>
  );
}
