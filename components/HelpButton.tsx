"use client";

import { useRef } from "react";
import { useSettings } from "@/components/Settings";

// "Help" pill for the top of each page. Opens a small branded popup that points people to the organizer
// and answers the problems most likely to come up (new phone, name taken, something broken).
export default function HelpButton() {
  const { ORGANIZER } = useSettings();
  const dialog = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button type="button" className="help-btn" onClick={() => dialog.current?.showModal()} aria-haspopup="dialog">
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="10" cy="10" r="8.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M7.7 7.6a2.4 2.4 0 0 1 4.6.9c0 1.6-2.3 1.9-2.3 3.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="10" cy="14.6" r="1" fill="currentColor" />
        </svg>
        <span>Help</span>
      </button>

      <dialog
        ref={dialog}
        className="help-dialog"
        aria-labelledby="help-title"
        onClick={(e) => {
          // A tap on the dimmed area outside the card closes it.
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div className="help-card">
          <p className="eyebrow">Need a hand?</p>
          <h2 id="help-title">Reach out to <em>{ORGANIZER}</em></h2>
          <p className="help-lede">They run the trip and this site. Send a text with any problem, question or idea.</p>
          <ul className="help-list">
            <li>
              <b>New phone or browser?</b>
              <span>Tap Join the trip and enter your name again. Confirm it&apos;s you and your picks come right back.</span>
            </li>
            <li>
              <b>Something looks wrong?</b>
              <span>Say which page and what you see. A screenshot helps.</span>
            </li>
            <li>
              <b>Ideas for the trip?</b>
              <span>Post them in the suggestion box in the Clubhouse.</span>
            </li>
          </ul>
          <form method="dialog">
            <button className="btn small help-close" type="submit">Got it</button>
          </form>
        </div>
      </dialog>
    </>
  );
}
