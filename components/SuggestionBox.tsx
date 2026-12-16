"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { TRIP_SLUG, getPasscode, getToken } from "@/lib/board";

type Item = { id: string; author: string; message: string; created_at: string; votes: number; voted: boolean; own: boolean };

function ago(iso: string) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// The suggestion box: a feed everyone can read. Golfers on the trip can post and upvote.
export default function SuggestionBox({ canPost, hole = 4 }: { canPost: boolean; hole?: number }) {
  const [items, setItems] = useState<Item[]>([]);
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.rpc("get_suggestions", { p_slug: TRIP_SLUG, p_token: getToken(), p_passcode: getPasscode() });
    if (data && !(data as { locked?: boolean }).locked) setItems((data as { items: Item[] }).items);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!message.trim()) {
      setError("Write a suggestion first.");
      return;
    }
    setState("sending");
    setError("");
    const { error } = await supabase.rpc("submit_feedback", {
      p_slug: TRIP_SLUG,
      p_token: getToken(),
      p_message: message.trim(),
      p_passcode: getPasscode(),
    });
    if (error) {
      setState("idle");
      setError(error.message || "That didn't post. Try again.");
      return;
    }
    setMessage("");
    setState("sent");
    load();
  }

  async function upvote(item: Item) {
    if (!canPost || item.own) return;
    setBusy(item.id);
    setError("");
    // Show the change straight away; the feed reloads with the real count.
    setItems((list) => list.map((x) => (x.id === item.id ? { ...x, voted: !x.voted, votes: x.votes + (x.voted ? -1 : 1) } : x)));
    const { error } = await supabase.rpc("toggle_suggestion_vote", { p_slug: TRIP_SLUG, p_token: getToken(), p_feedback_id: item.id, p_passcode: getPasscode() });
    setBusy(null);
    if (error) setError(error.message || "That didn't go through.");
    load();
  }

  return (
    <section>
      <p className="hole">Hole {hole}</p>
      <h2>The suggestion box</h2>

      {canPost ? (
        <form className="suggest panel" onSubmit={send}>
          <textarea
            className="suggest-input"
            value={message}
            onChange={(e) => { setMessage(e.target.value); setError(""); if (state === "sent") setState("idle"); }}
            placeholder="Ideas, questions, requests…"
            maxLength={500}
            rows={2}
            aria-label="Your suggestion"
          />
          <div className="suggest-foot">
            <span className="suggest-hint">{state === "sent" ? "Posted. Thanks!" : "Everyone on the trip can see this."}</span>
            <button className="btn small" type="submit" disabled={state === "sending"}>
              {state === "sending" ? "Posting…" : "Post"}
            </button>
          </div>
        </form>
      ) : (
        <p className="suggest-join"><Link href="/welcome">Join the trip</Link> to post ideas and upvote.</p>
      )}
      {error && <p className="error">{error}</p>}

      {items.length > 0 ? (
        <ul className="feed">
          {items.map((it) => (
            <li key={it.id} className="feed-item panel">
              <button
                className={it.voted ? "upvote on" : "upvote"}
                onClick={() => upvote(it)}
                disabled={!canPost || it.own || busy === it.id}
                aria-pressed={it.voted}
                aria-label={it.own ? `Your suggestion, ${it.votes} upvotes` : `${it.voted ? "Remove upvote" : "Upvote"}, ${it.votes} upvotes`}
                title={it.own ? "Your suggestion" : canPost ? "Upvote" : "Join the trip to upvote"}
              >
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3.5l5 6.5H3z" fill="currentColor" /></svg>
                <span>{it.votes}</span>
              </button>
              <div className="feed-body">
                <p className="feed-message">{it.message}</p>
                <p className="feed-meta">{it.author}{it.own ? " · you" : ""} · {ago(it.created_at)}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="note feed-empty">No suggestions yet.{canPost ? " Start one above." : ""}</p>
      )}
    </section>
  );
}
