"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Backdrop, { Flag, type Photo } from "@/components/Backdrop";
import { Crest } from "@/components/Brand";
import HelpButton from "@/components/HelpButton";
import { supabase } from "@/lib/supabase";
import {
  TRIP_SLUG, type Answer, type Board, type Me,
  clearToken, costShare, dollarRange, getPasscode, getToken, leaders, rankWindows, setToken, splitName, windowDays, windowLabel,
} from "@/lib/board";
import { useSettings } from "@/components/Settings";
import { tripSpan } from "@/lib/settings";

type Step = "name" | "dates" | "done";

const STEPS: Step[] = ["name", "dates", "done"];
const SCENE: Record<Step, Photo> = { name: "scene", dates: "tee", done: "scene" };
const NEXT_ANSWER: Record<Answer, Answer> = { no: "yes", yes: "maybe", maybe: "no" };
const ANSWER_LABEL: Record<Answer, string> = { yes: "Can go", maybe: "Maybe", no: "Can't" };
const RSVP_LABEL: Record<Answer, string> = { yes: "I’m in", maybe: "Maybe", no: "Can’t make it" };

export default function Welcome() {
  const settings = useSettings();
  const { site: SITE } = settings;
  const span = tripSpan(settings);
  const [board, setBoard] = useState<Board | null>(null);
  const [failed, setFailed] = useState(false);
  const [token, setTokenState] = useState<string | null>(null);
  const [step, setStep] = useState<Step>("name");
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // Set when the typed name is already on the list: we ask "Is this you?" instead of blocking.
  const [claimable, setClaimable] = useState(false);
  // Who this device is, so their own earlier answers aren't counted twice in the "can go" numbers.
  const [meId, setMeId] = useState<string | null>(null);
  // Their saved status, so someone who said they can't make it sees "Can't make it" picked again.
  const [meStatus, setMeStatus] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const passcode = getPasscode();
      const { data, error } = await supabase.rpc("get_board", { p_slug: TRIP_SLUG, p_passcode: passcode });
      if (error || !data) {
        setFailed(true);
        return;
      }
      if ((data as { locked?: boolean }).locked) {
        window.location.replace("/"); // the home page asks for the passcode
        return;
      }
      setBoard(data as Board);
      const saved = getToken();
      if (!saved) return;
      const mine = await supabase.rpc("get_me", { p_slug: TRIP_SLUG, p_token: saved, p_passcode: passcode });
      const me = mine.data as Me | null;
      if (!me) {
        clearToken(); // the invite was removed; start fresh
        return;
      }
      setTokenState(saved);
      setMeId(me.id);
      setMeStatus(me.status);
      const saved_name = splitName(me.name);
      setFirst(saved_name.first);
      setLast(saved_name.last);
      setAnswers(me.answers ?? {});
    })();
  }, []);

  if (!board) {
    return (
      <>
        <Backdrop photo="scene" deep />
        <div className="loading">{failed ? "Couldn't load the trip. Check your connection." : "One moment…"}</div>
      </>
    );
  }

  const name = `${first.trim()} ${last.trim()}`.trim();

  const lockedWindow = board.windows.find((w) => w.id === board.trip.locked_window_id) ?? null;
  // Once the date is locked there is one question: can you make it? Blank until they choose
  // (or what they said before, if they're coming back).
  const lockedPick: Answer | null = lockedWindow
    ? answers[lockedWindow.id] ?? (meStatus === "out" ? "no" : null)
    : null;

  async function save() {
    let status = "in";
    const full: Record<string, Answer> = {};
    if (lockedWindow) {
      if (!lockedPick) {
        setError("Choose one to finish.");
        return;
      }
      // Keep whatever they said about the other dates before the lock; only the locked date changes.
      for (const w of board!.windows) if (answers[w.id]) full[w.id] = answers[w.id];
      full[lockedWindow.id] = lockedPick;
      status = lockedPick === "yes" ? "in" : lockedPick === "maybe" ? "maybe" : "out";
    } else {
      // Before the lock, adding your name means you are in, and untouched dates count as "can't".
      for (const w of board!.windows) full[w.id] = answers[w.id] ?? "no";
    }
    setSaving(true);
    setError("");
    const { data, error } = await supabase.rpc("submit_response", {
      p_slug: TRIP_SLUG,
      p_token: token,
      p_name: name,
      p_status: status,
      p_answers: full,
      p_passcode: getPasscode(),
    });
    setSaving(false);
    if (error || !data) {
      setError(error?.message || "That didn't save. Try again.");
      return;
    }
    setToken(data as string);
    setTokenState(data as string);
    setStep("done");
  }

  // Hand this device the existing profile for that name, load their picks, and carry on to dates.
  async function claim() {
    setSaving(true);
    setError("");
    const passcode = getPasscode();
    const { data, error } = await supabase.rpc("claim_profile", { p_slug: TRIP_SLUG, p_name: name, p_passcode: passcode });
    if (error || !data) {
      setSaving(false);
      setError(error?.message || "That didn't work. Try again.");
      return;
    }
    const claimed = data as string;
    setToken(claimed);
    setTokenState(claimed);
    const mine = await supabase.rpc("get_me", { p_slug: TRIP_SLUG, p_token: claimed, p_passcode: passcode });
    const me = mine.data as Me | null;
    if (me) {
      setMeId(me.id);
      setMeStatus(me.status);
      const n = splitName(me.name);
      setFirst(n.first);
      setLast(n.last);
      setAnswers(me.answers ?? {});
    }
    setSaving(false);
    setClaimable(false);
    setStep("dates");
  }

  // Capitalise each word of what they typed, for the "already on the list" message.
  const titleCase = (t: string) => t.replace(/(^|\s)(\S)/g, (_m, sp: string, c: string) => sp + c.toUpperCase());
  const index = STEPS.indexOf(step);

  // Everyone else's answers decide the leader, so it doesn't jump around while you tap.
  // Your own "yes" is then added live, so you see the count go up when you join a date.
  const others = rankWindows({ ...board, answers: board.answers.filter((a) => a.golfer_id !== meId) });
  const othersYes = new Map(others.map((r) => [r.window.id, r.yes]));
  const leadIds = lockedWindow ? new Set([lockedWindow.id]) : leaders(others);
  const leadWindow = lockedWindow ?? (leadIds.size === 1 ? others[0].window : null);
  const canGo = (id: string) => (othersYes.get(id) ?? 0) + (answers[id] === "yes" ? 1 : 0);

  return (
    <>
      <Backdrop photo={SCENE[step]} deep />
      <div className="flow">
        <div className="dots" aria-label={`Step ${index + 1} of ${STEPS.length}`}>
          {STEPS.map((s, i) => <i key={s} className={i < index ? "done" : i === index ? "now" : ""} />)}
          <HelpButton />
          {step !== "done" && <Link href="/">Close</Link>}
        </div>

        {step === "name" && (
          <form
            className="scene"
            key="name"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!first.trim() || !last.trim()) {
                setError("Enter your first and last name to continue.");
                return;
              }
              setError("");
              // Catch a name that's already on the list before they spend time picking dates.
              setSaving(true);
              const { data: taken } = await supabase.rpc("name_taken", {
                p_slug: TRIP_SLUG, p_name: name, p_token: token, p_passcode: getPasscode(),
              });
              setSaving(false);
              if (taken) {
                setClaimable(true);
                return;
              }
              setStep("dates");
            }}
          >
            <p className="eyebrow"><Flag />Welcome</p>
            <h1>You're invited to <em>{SITE.place}.</em></h1>
            <p className="lede">A golf trip{lockedWindow ? `, ${windowLabel(lockedWindow)}` : span ? `, ${span}` : ""}. Add your name to claim a spot.</p>
            <div className="controls">
              <div className="name-fields">
                <input
                  className="field-input"
                  value={first}
                  onChange={(e) => { setFirst(e.target.value); setError(""); setClaimable(false); }}
                  placeholder="First name"
                  maxLength={18}
                  autoComplete="given-name"
                  autoCapitalize="words"
                  aria-label="Your first name"
                />
                <input
                  className="field-input"
                  value={last}
                  onChange={(e) => { setLast(e.target.value); setError(""); setClaimable(false); }}
                  placeholder="Last name"
                  maxLength={20}
                  autoComplete="family-name"
                  autoCapitalize="words"
                  aria-label="Your last name"
                />
              </div>
              {error && <p className="error">{error}</p>}
              {claimable ? (
                <div className="claim panel" role="alert">
                  <p className="claim-title">Welcome back!</p>
                  <p className="claim-text">{titleCase(name)} is already on the list. On a new phone or browser? Pick up where you left off.</p>
                  <div className="nav">
                    <button className="btn" type="button" disabled={saving} onClick={claim}>{saving ? "One moment…" : "Yes, that’s me"}</button>
                    <button className="btn ghost" type="button" disabled={saving} onClick={() => { setClaimable(false); setError("Use a different name, like adding a middle initial."); }}>Not me</button>
                  </div>
                </div>
              ) : (
                <div className="nav"><button className="btn" type="submit" disabled={saving}>{saving ? "Checking…" : "I’m in"}</button></div>
              )}
            </div>
          </form>
        )}

        {step === "dates" && lockedWindow && (
          <div className="scene dates" key="locked">
            <p className="eyebrow"><Flag />Good to have you, {first}</p>
            <h1>Can you make <em>{windowLabel(lockedWindow)}?</em></h1>
            <p className="lede">
              The date is set: {windowDays(lockedWindow)}, {lockedWindow.start_date.slice(0, 4)}.
              {(othersYes.get(lockedWindow.id) ?? 0) > 0 && <> <b className="lede-lead">{othersYes.get(lockedWindow.id)} can go</b> so far.</>}
            </p>
            <div className="controls choices" role="radiogroup" aria-label={`Can you make ${windowLabel(lockedWindow)}?`}>
              {(["yes", "maybe", "no"] as Answer[]).map((a) => (
                <button
                  key={a}
                  role="radio"
                  aria-checked={lockedPick === a}
                  className={`choice rsvp ${lockedPick === a ? (a === "no" ? "out" : a) : ""}`}
                  onClick={() => { setAnswers({ ...answers, [lockedWindow.id]: a }); setError(""); }}
                >
                  {RSVP_LABEL[a]}
                  <i className="rsvp-dot" aria-hidden="true" />
                </button>
              ))}
            </div>
            {(() => {
              const share = costShare(board.trip.cost_lines ?? [], (othersYes.get(lockedWindow.id) ?? 0) + 1);
              if (!share.rows.length) return null;
              return (
                <p className="rsvp-cost">
                  <b>I&apos;m in</b> means you&apos;re in for your share of the house and tee times: about <b>{dollarRange(share.total, share.totalMax)}</b>
                  {share.hasShared ? ", less as more of us join" : ""}. Food and drinks are split after the trip.
                </p>
              );
            })()}
            {error && <p className="error">{error}</p>}
            <div className="nav">
              <button className="btn ghost" disabled={saving} onClick={() => setStep("name")}>Back</button>
              <button className="btn" disabled={saving} onClick={save}>{saving ? "Saving…" : "Finish"}</button>
            </div>
          </div>
        )}

        {step === "dates" && !lockedWindow && (
          <div className="scene dates" key="dates">
            <p className="eyebrow"><Flag />Good to have you, {first}</p>
            <h1>Which dates are <em>best?</em></h1>
            <p className="lede">
              {lockedWindow ? <>The date is set: <b className="lede-lead">{windowLabel(lockedWindow)}</b>. Can you make it? </> : leadWindow ? <>Most of the group can make <b className="lede-lead">{windowLabel(leadWindow)}</b>. </> : ""}
              {board.windows.length ? "Tap once for yes, twice for maybe." : "No dates to vote on yet. Tap Finish; they'll show up on the Clubhouse once they're added."}
            </p>
            <div className="controls choices">
              {board.windows.map((w) => {
                const a = answers[w.id] ?? "no";
                const lead = leadIds.has(w.id);
                const n = canGo(w.id);
                return (
                  <button
                    key={w.id}
                    className={`choice ${a === "no" ? "" : a}${lead ? " lead" : ""}`}
                    aria-label={`${windowLabel(w)}, ${windowDays(w)}${lead ? ", leading" : ""}, ${n} can go: ${ANSWER_LABEL[a]}`}
                    onClick={() => setAnswers({ ...answers, [w.id]: NEXT_ANSWER[a] })}
                  >
                    <span className="choice-date">
                      {windowLabel(w)}
                      <span className="choice-sub">
                        {lead && <><Flag />{lockedWindow ? "The date · " : leadIds.size > 1 ? "Tied · " : "Leading · "}</>}
                        {n > 0 ? `${n} can go` : "No one yet"}
                      </span>
                    </span>
                    <small>{ANSWER_LABEL[a]}</small>
                  </button>
                );
              })}
            </div>
            {error && <p className="error">{error}</p>}
            <div className="nav">
              <button className="btn ghost" disabled={saving} onClick={() => setStep("name")}>Back</button>
              <button className="btn" disabled={saving} onClick={save}>{saving ? "Saving…" : "Finish"}</button>
            </div>
          </div>
        )}

        {step === "done" && (
          <div className="scene" key="done">
            <Crest size={156} venue={SITE.place} year={SITE.year} className="done-crest" />
            <p className="eyebrow"><Flag />All set</p>
            {lockedPick === "no" ? (
              <>
                <h1>Thanks for letting us know, <em>{first}.</em></h1>
                <p className="lede">If plans change, come back and update your answer any time.</p>
              </>
            ) : lockedPick === "maybe" ? (
              <>
                <h1>You&apos;re down as a maybe, <em>{first}.</em></h1>
                <p className="lede">Come back and switch to I&apos;m in once you know about {windowLabel(lockedWindow!)}.</p>
              </>
            ) : lockedWindow ? (
              <>
                <h1>See you in {windowLabel(lockedWindow).split(" ")[0]}, <em>{first}.</em></h1>
                <p className="lede">You&apos;re on the board for {windowLabel(lockedWindow)}. You can change your answer any time.</p>
              </>
            ) : (
              <>
                <h1>You’re on the board, <em>{first}.</em></h1>
                <p className="lede">See who else is in and which dates are leading. You can change your answers any time.</p>
              </>
            )}
            {lockedWindow && (() => {
              // Their answer counted against the whole group, so the step they just took shows as progress.
              const others = board.golfers.filter((g) => g.id !== meId);
              const answerOf = (id: string) => board.answers.find((x) => x.golfer_id === id && x.window_id === lockedWindow.id)?.answer;
              const decided = others.filter((g) => g.status === "out" || answerOf(g.id) === "yes" || answerOf(g.id) === "no").length + (lockedPick === "maybe" ? 0 : 1);
              const total = others.length + 1;
              return (
                <p className="boost">
                  <b>{decided} of {total}</b> confirmed{lockedPick === "maybe" ? " so far" : ""}.{" "}
                  {lockedPick === "maybe" ? "Switching to I’m in moves us closer to booking." : "Every answer gets us closer to booking."}
                </p>
              );
            })()}
            <div className="nav"><Link className="btn" href="/">See the trip</Link></div>
          </div>
        )}

        {SCENE[step] === "tee" && <p className="credit">Photo: Brandonrush, CC0, via Wikimedia Commons.</p>}
      </div>
    </>
  );
}
