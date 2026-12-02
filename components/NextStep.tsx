"use client";

import Link from "next/link";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { TRIP_SLUG, confirmedCount, costShare, depositCents, dollarRange, dollars, getPasscode, getToken, shortDate, splitName, type Board, type Me } from "@/lib/board";
import { useSettings } from "@/components/Settings";

// The one thing the group needs from this golfer to move toward booking:
//  - still deciding: lock in your answer
//  - in: send your deposit (tap "I've sent my deposit", or "I've told the organizer"); a deposit locks in your spot.
//    Kept to one line: what it covers (and the true-up) lives on Hole 1, one tap away via "What's it cover?"
// (Profiles are optional for now, so there's no prompt to fill one in.)
export default function NextStep({ board, me, onChange }: { board: Board; me: Me | null; onChange?: () => void }) {
  const { site: SITE, ORGANIZER } = useSettings();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [thanks, setThanks] = useState<"app" | "told_organizer" | null>(null);
  if (!me || me.status === "out") return null;

  const { trip } = board;
  const lockedId = trip.locked_window_id;
  const answer = lockedId ? me.answers?.[lockedId] ?? null : null;
  if (!lockedId || answer === "no") return null;

  if (answer !== "yes") {
    return (
      <div id="your-part" className="next-step panel">
        <p className="eyebrow">Your next step</p>
        <h3>Lock in your answer</h3>
        <p>You&apos;re still deciding on the date. Every yes moves the group closer to booking the house and tee times.</p>
        <Link className="btn small" href="/welcome">Lock in my answer</Link>
      </div>
    );
  }

  const share = costShare(trip.cost_lines ?? [], confirmedCount(board));
  const estimate = share.rows.length ? dollarRange(share.total, share.totalMax) : null;
  // The deposit each confirmed golfer sends the organizer (set on the trip), and how.
  const deposit = depositCents(trip) ? dollars(depositCents(trip)) : null;
  const dueText = trip.deposit_due ? `by ${shortDate(trip.deposit_due)}` : "as soon as you can";
  const payHow = trip.pay_note || "Venmo or Zelle";

  // Opens the breakdown on Hole 1 and scrolls to it.
  function openCost(e: React.MouseEvent) {
    const el = document.getElementById("cost") as HTMLDetailsElement | null;
    if (!el) return;
    e.preventDefault();
    el.open = true;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function confirm(via: "app" | "told_organizer") {
    setBusy(true);
    setError("");
    const { error } = await supabase.rpc("confirm_share", {
      p_slug: TRIP_SLUG, p_token: getToken(), p_passcode: getPasscode(), p_via: via, p_estimate: estimate,
    });
    setBusy(false);
    if (error) { setError(error.message || "That didn't save. Try again."); return; }
    setThanks(via);
    onChange?.();
  }

  // Just confirmed: a short thank-you, then the card steps aside on the next visit.
  if (thanks) {
    return (
      <div id="your-part" className="next-step panel done">
        <p className="eyebrow">Your part</p>
        <h3>Thanks, {splitName(me.name).first}</h3>
        <p>
          {thanks === "told_organizer" ? `Noted that you've told ${SITE.organizer} about your deposit.` : "Thanks for sending your deposit."}{" "}
          {ORGANIZER} will confirm it once it lands. Your spot is locked in.
        </p>
      </div>
    );
  }
  if (me.share_confirmed_at || !estimate) return null;

  return (
    <div id="your-part" className="next-step panel">
      <p className="eyebrow">Your next step</p>
      <h3>Send your deposit</h3>
      <p><b>{deposit ?? estimate}</b> to {SITE.organizer} via {payHow} {dueText}. It locks in your spot.</p>
      <div className="next-actions">
        <button className="btn small" disabled={busy} onClick={() => confirm("app")}>{busy ? "One moment…" : "I've sent my deposit"}</button>
        <button className="btn small ghost" disabled={busy} onClick={() => confirm("told_organizer")}>I&apos;ve told {SITE.organizer}</button>
      </div>
      <a className="next-more" href="#cost" onClick={openCost}>What&apos;s it cover?</a>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
