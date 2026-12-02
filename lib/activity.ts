import { windowLabel, type Answer } from "@/lib/board";

export type Snapshot = { start_date: string; end_date: string; answer: Answer }[];
export type ActivityEntry = {
  id: number;
  golfer_id: string | null;
  golfer_name: string | null;
  actor: "golfer" | "organizer" | "system";
  action: string;
  details: Record<string, unknown>;
  created_at: string;
};
export type FeedbackNote = {
  id: string;
  golfer_id: string | null;
  golfer_name: string;
  message: string;
  created_at: string;
  read_at: string | null;
  archived: boolean;
  feedback_votes?: { count: number }[];
};

const STATUS: Record<string, string> = { invited: "Invited", in: "In", maybe: "Maybe", out: "Can't make it" };

export function when(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

const label = (s: { start_date: string; end_date: string }) => windowLabel({ id: "", start_date: s.start_date, end_date: s.end_date });

// "Yes: Apr 15–18, May 13–16 · Maybe: Apr 1–4" (dates they said no to are left out to keep it short).
export function answersLine(snap: unknown): string {
  const list = Array.isArray(snap) ? (snap as Snapshot) : [];
  const yes = list.filter((a) => a.answer === "yes").map(label);
  const maybe = list.filter((a) => a.answer === "maybe").map(label);
  const parts = [];
  if (yes.length) parts.push(`Yes: ${yes.join(", ")}`);
  if (maybe.length) parts.push(`Maybe: ${maybe.join(", ")}`);
  return parts.length ? parts.join(" · ") : "No dates picked";
}

// Turns a log entry into a headline plus optional detail lines for the Trip desk.
export function describe(e: ActivityEntry): { title: string; lines: { text: string; muted?: boolean; quote?: boolean }[] } {
  const d = e.details;
  const who = e.golfer_name ?? "Someone";
  const dates = d.start_date && d.end_date ? label(d as { start_date: string; end_date: string }) : "";
  switch (e.action) {
    case "joined":
      return { title: `${who} joined the trip`, lines: [{ text: answersLine(d.answers) }] };
    case "answered_invite":
      return { title: `${who} answered their invite`, lines: [{ text: answersLine(d.answers) }] };
    case "updated_answers":
      return {
        title: `${who} changed their dates`,
        lines: [
          { text: `Now: ${answersLine(d.answers)}` },
          { text: `Was: ${answersLine(d.previous_answers)}`, muted: true },
          ...(d.previous_name ? [{ text: `Name changed from ${d.previous_name}`, muted: true }] : []),
        ],
      };
    case "sent_feedback":
      return { title: `${who} posted a suggestion`, lines: [{ text: String(d.message ?? ""), quote: true }] };
    case "upvoted":
      return { title: `${who} upvoted ${d.author ?? "a"}'s suggestion`, lines: [{ text: String(d.message ?? ""), muted: true }] };
    case "removed_upvote":
      return { title: `${who} took back an upvote`, lines: [{ text: String(d.message ?? ""), muted: true }] };
    case "claimed_on_new_device":
      return { title: `${who} signed in on a new device`, lines: [{ text: "Claimed their profile by name", muted: true }] };
    case "started_round":
      return { title: `${who} started a round`, lines: d.round ? [{ text: String(d.round), muted: true }] : [] };
    case "entered_score":
      return {
        title: `${who} entered ${d.player === who ? "their" : `${d.player}'s`} score on hole ${d.hole}`,
        lines: [{ text: `${d.strokes} strokes, ${d.putts} putts${d.was ? ` (was ${(d.was as { strokes: number }).strokes} and ${(d.was as { putts: number }).putts})` : ""}`, muted: true }],
      };
    case "confirmed_share":
      return { title: d.via === "told_organizer" ? `${who} says they texted you about their deposit` : `${who} marked their deposit sent`, lines: d.estimate ? [{ text: `Estimate at the time: ${d.estimate}`, muted: true }] : [] };
    case "organizer_confirmed_share":
      return { title: `You marked ${who}'s deposit in`, lines: [] };
    case "organizer_unconfirmed_share":
      return { title: `You unmarked ${who}'s deposit`, lines: [] };
    case "organizer_updated_profile":
      return { title: `You updated ${who}'s profile`, lines: [] };
    case "updated_profile":
      return { title: `${who} updated their profile`, lines: [] };
    case "sent_deposit":
      return { title: `${who} says they sent their deposit`, lines: [{ text: "Confirm it in Money once it arrives", muted: true }] };
    case "unsent_deposit":
      return { title: `${who} took back "deposit sent"`, lines: [] };
    case "organizer_changed_deposit":
      return { title: `You marked ${who}'s deposit ${d.to === "confirmed" ? "confirmed" : d.to === "sent" ? "sent" : "unpaid"}`, lines: [] };
    case "organizer_posted_announcement":
      return { title: "You posted an announcement", lines: [{ text: String(d.message ?? ""), quote: true }] };
    case "organizer_cleared_announcement":
      return { title: "You cleared the announcement", lines: [] };
    case "snapshot":
      return { title: `${who}: starting record`, lines: [{ text: `${STATUS[String(d.status)] ?? d.status} · ${answersLine(d.answers)}` }] };
    case "organizer_added_golfer":
      return { title: `You added ${who}`, lines: [] };
    case "organizer_removed_golfer":
      return { title: `You removed ${who}`, lines: [{ text: `Had: ${answersLine(d.answers)}`, muted: true }] };
    case "organizer_changed_golfer":
      return {
        title: `You changed ${who}`,
        lines: [
          ...(d.from_status !== d.to_status ? [{ text: `${STATUS[String(d.from_status)]} → ${STATUS[String(d.to_status)]}` }] : []),
          ...(d.previous_name ? [{ text: `Renamed from ${d.previous_name}` }] : []),
        ],
      };
    case "organizer_added_dates":
      return { title: `You added ${dates}`, lines: [] };
    case "organizer_removed_dates":
      return { title: `You removed ${dates}`, lines: [] };
    case "organizer_changed_dates":
      return { title: `You changed dates to ${dates}`, lines: [] };
    case "organizer_locked_dates":
      return { title: `You locked in ${dates}`, lines: [] };
    case "organizer_unlocked_dates":
      return { title: `You unlocked ${dates}`, lines: [] };
    case "organizer_changed_settings": {
      const names: Record<string, string> = { name: "trip name", tagline: "line above the name", max_golfers: "field size", passcode: "passcode", setup: "trip setup" };
      const changed = Object.keys(d).map((k) => `${names[k] ?? k}: ${d[k]}`);
      return { title: "You changed trip settings", lines: changed.map((text) => ({ text })) };
    }
    default:
      return { title: `${who}: ${e.action.replace(/_/g, " ")}`, lines: [] };
  }
}
