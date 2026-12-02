import { shortDate, type Board, type Me } from "@/lib/board";

// The group's progress toward a fully booked trip, as a compact stepper: five dots in a row,
// a line on where the headcount stands, and what's next spelled out underneath.
// It shows progress, never who's holding things up (the organizer nudges from the Trip desk).

type Step = { key: string; label: string; done: boolean };

export default function RoadToTee({ board }: { board: Board; me?: Me | null; lockedLabel?: string }) {
  const { golfers, trip } = board;
  const lockedId = trip.locked_window_id;
  const answerOf = (id: string) => board.answers.find((x) => x.golfer_id === id && x.window_id === lockedId)?.answer ?? null;
  const committedList = golfers.filter((g) => g.status !== "out" && answerOf(g.id) === "yes");
  const committed = committedList.length;
  // Deposits count once the organizer confirms them on the Trip desk (a golfer's "I've sent it" waits for that).
  const depositsIn = committedList.filter((g) => g.deposit === "confirmed").length;
  const depositDue = trip.deposit_due ? shortDate(trip.deposit_due) : null;
  // Everyone holding a spot (in and maybes) counts toward the minimum to book; spots open is what's left.
  const holding = golfers.filter((g) => g.status !== "out").length;
  const min = trip.min_golfers ?? 8;
  const reached = holding >= min;
  const open = Math.max(trip.max_golfers - holding, 0);
  const bookBy = trip.rsvp_deadline ? shortDate(trip.rsvp_deadline) : null; // set on the Trip desk
  const spotsLine = open > 0 ? `${open} ${open === 1 ? "spot" : "spots"} still open to join` : "the field is full";

  const steps: Step[] = [
    { key: "date", label: "Date", done: !!lockedId },
    { key: "headcount", label: "Headcount", done: reached },
    { key: "house", label: "House", done: !!trip.house_booked_at },
    { key: "deposits", label: "Deposits", done: committed > 0 && depositsIn === committed },
    { key: "tees", label: "Tee times", done: !!trip.tees_booked_at },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const now = steps.find((s) => !s.done) ?? null;
  const by = bookBy ? `By ${bookBy}.` : "";

  // What's next, in plain words.
  let title = "Everything's booked";
  let sub = "See you on the first tee.";
  if (now?.key === "headcount") {
    title = `Headcount: ${holding} of ${min} to book`;
    sub = `${min - holding} more to book the house and tee times · ${spotsLine}`;
  } else if (now?.key === "house" && !trip.tees_booked_at) {
    title = "Next up: book the house and tee times";
    sub = by || "Booking soon.";
  } else if (now?.key === "house") {
    title = "Next up: book the house";
    sub = by || "Booking soon.";
  } else if (now?.key === "deposits") {
    title = "Next up: deposits";
    sub = depositsIn > 0 ? `${depositsIn} of ${committed} in` : depositDue ? `Due ${depositDue}` : "Coming in now";
  } else if (now?.key === "tees") {
    title = "Next up: book tee times";
    sub = by || "Booking soon.";
  }

  return (
    <div className="road panel">
      <div className="road-head">
        <p className="eyebrow">Road to the first tee</p>
        <p className="road-count"><b>{doneCount}</b> of {steps.length} done</p>
      </div>

      <ol className="road-track" aria-label={`${doneCount} of ${steps.length} steps done`}>
        {steps.map((s) => (
          <li key={s.key} className={s.done ? "done" : now?.key === s.key ? "now" : ""}>
            <span className="road-dot" aria-hidden="true">{s.done ? "✓" : ""}</span>
            <span className="road-label">{s.label}<span className="sr-only">{s.done ? ": done" : now?.key === s.key ? ": in progress" : ": to come"}</span></span>
          </li>
        ))}
      </ol>

      {/* One line, so the whole card fits on the first screen with the announcement under it. */}
      {reached && (
        <p className="road-reached">
          <b>✓ Headcount reached</b>
          <span>· {committed} locked in</span>
          {depositsIn > 0 && depositsIn === committed && <span className="road-shares all">· ✓ Every deposit in</span>}
        </p>
      )}

      <div className={now ? "road-now" : "road-now all"}>
        <b>{title}</b>
        <span>{sub}</span>
      </div>
    </div>
  );
}
