import { confirmedCount, costShare, depositCents, dollarRange, dollars, type Board } from "@/lib/board";

// The deposit, collapsed to the one number that matters; tap for the breakdown.
// The deposit is each golfer's share with a full field. Today's share (at the current headcount) sits
// underneath, so every golfer who joins visibly brings it down toward the deposit. A true-up after the trip
// settles the final numbers; food and drinks are split then too.
export default function CostCard({ board }: { board: Board }) {
  const { trip } = board;
  const field = trip.max_golfers;
  const full = costShare(trip.cost_lines ?? [], field);
  if (!full.rows.length) return null;
  const people = confirmedCount(board);
  const now = costShare(trip.cost_lines ?? [], people);
  const deposit = depositCents(trip);

  return (
    <details id="cost" className="cost panel">
      <summary>
        <span className="cost-head">
          <span className="eyebrow">Your deposit</span>
          <b className="cost-big">{dollars(deposit)}</b>
          <span className="cost-sub">House + tee times, split {field} ways</span>
        </span>
        <span className="cost-more" aria-hidden="true" />
      </summary>
      <dl className="cost-lines">
        {full.rows.map((r) => (
          <div key={r.label}>
            <dt>
              {r.label}
              <small>{r.split === "shared" ? `${r.note ? `${r.note[0].toUpperCase()}${r.note.slice(1)} · ` : ""}${dollarRange(r.cents, r.hi)} total ÷ ${field} golfers` : `Per golfer${r.note ? ` · ${r.note}` : ""}`}</small>
            </dt>
            <dd>{dollarRange(r.each, r.eachMax)}</dd>
          </div>
        ))}
      </dl>
      {full.hasShared && people < field && (
        <p className="cost-drop">At {people} confirmed today it&apos;s about {dollarRange(now.total, now.totalMax)} each. Every golfer who joins brings it down toward the deposit.</p>
      )}
      <p className="cost-note"><b>Final numbers come after the trip.</b> Once every bill is in, a quick true-up settles the difference either way. Food and drinks are split then too.</p>
    </details>
  );
}
