export const TRIP_SLUG = "golf-trip";
const TOKEN_KEY = `golf-trip:${TRIP_SLUG}:token`;
const PASS_KEY = `golf-trip:${TRIP_SLUG}:passcode`;

export type Status = "invited" | "in" | "maybe" | "out";
export type Answer = "yes" | "maybe" | "no";
export type DateWindow = { id: string; start_date: string; end_date: string };
export type Deposit = "none" | "sent" | "confirmed";
// ready: said yes to the locked date and their profile is done (or the organizer checked it off).
export type Golfer = { id: string; name: string; status: Status; deposit?: Deposit; ready?: boolean; share?: boolean };
// "shared": a group total split by everyone confirmed (the house). "each": the same for every golfer (green fees).
// cents_max (optional) makes it a range, e.g. a house that could cost $3,500 to $4,000.
// note (optional) is a short detail shown under the line, e.g. "2026 guest rate with cart, before tax".
export type CostLine = { label: string; cents: number; cents_max?: number | null; split?: "shared" | "each"; note?: string | null };
export type House = { name?: string; address?: string; link?: string; checkin?: string; checkout?: string; notes?: string };
// When each golfer expects to reach the house on Thursday. Check-in is 4 PM and everyone is in
// by Thursday night (golf starts early Friday). Windows, not times, so the organizer can count who's
// there for the welcome scramble ("scramble" = arriving by 5 PM, for a tee time around 5:30).
export const CHECK_IN = "4 PM";
export const ARRIVALS = [
  { id: "thu_4", label: "Thu 4–5 PM", long: "Thursday 4–5 PM", scramble: true },
  { id: "thu_5", label: "Thu 5–6 PM", long: "Thursday 5–6 PM", scramble: false },
  { id: "thu_6", label: "Thu 6–8 PM", long: "Thursday 6–8 PM", scramble: false },
  { id: "thu_8", label: "Thu after 8 PM", long: "Thursday after 8 PM", scramble: false },
] as const;
export const arrivalLabel = (id: string | null | undefined) => ARRIVALS.find((a) => a.id === id)?.long ?? "";

// Golf details for the Cup: how you play, for the team draw and tee-time logistics.
export type GolfDetails = {
  usual_score?: number;
  strength?: "driving" | "irons" | "short_game" | "putting";
  clubs?: "bringing" | "renting"; hand?: "right" | "left";
};

export type Profile = {
  ghin: string | null; handicap_index: number | null; handicap_source: "self" | "ghin";
  phone: string | null; shirt_size: string | null; arrival: string | null; travel: "driving" | "need_ride" | "flying" | null;
  golf?: GolfDetails | null;
  vehicle?: Vehicle | null; // for a gate pass or parking; only the golfer and organizer see it
  updated_at?: string;
};
export type Vehicle = { car?: string; color?: string; plate?: string; plate_state?: string };

export type Board = {
  trip: {
    name: string; tagline: string; max_golfers: number; locked_window_id: string | null;
    house_booked_at?: string | null; tees_booked_at?: string | null; min_golfers?: number;
    rsvp_deadline?: string | null; cost_lines?: CostLine[]; deposit_cents?: number | null; deposit_due?: string | null;
    pay_note?: string | null; announcement?: string | null; announcement_at?: string | null; house?: House;
  };
  windows: DateWindow[];
  golfers: Golfer[];
  answers: { golfer_id: string; window_id: string; answer: Answer }[];
};

export type Me = {
  id: string;
  name: string;
  status: Status;
  answers: Record<string, Answer>;
  deposit?: Deposit;
  profile?: Profile | null;
  profile_ok?: boolean; // the organizer checked off this golfer's profile step
  share_confirmed_at?: string | null; // golfer says their deposit is sent (app or told the organizer); the organizer confirms it on the Trip desk
  share_via?: "app" | "told_organizer" | "organizer" | null;
};

export type Ranked = { window: DateWindow; yes: number; maybe: number; no: number; marks: (Answer | null)[] };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// Dates are plain calendar days ("2027-04-15"), so they are read without any time zone.
function parts(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m, d };
}

export function windowLabel(w: DateWindow): string {
  const a = parts(w.start_date);
  const b = parts(w.end_date);
  if (a.m === b.m && a.y === b.y) return `${MONTHS[a.m - 1]} ${a.d}–${b.d}`;
  return `${SHORT[a.m - 1]} ${a.d} – ${SHORT[b.m - 1]} ${b.d}`;
}

export function windowDays(w: DateWindow): string {
  const day = (iso: string) => {
    const p = parts(iso);
    return DAYS[new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay()];
  };
  return `${day(w.start_date)} to ${day(w.end_date)}`;
}

export function daysUntil(iso: string): number {
  const p = parts(iso);
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((Date.UTC(p.y, p.m - 1, p.d) - today) / 86400000);
}

export function addDays(iso: string, n: number): string {
  const p = parts(iso);
  return new Date(Date.UTC(p.y, p.m - 1, p.d + n)).toISOString().slice(0, 10);
}

// Best window first: most "can go", then most "maybe", then the earliest date.
export function rankWindows(board: Board): Ranked[] {
  const slots = Math.max(board.trip.max_golfers, board.golfers.filter((g) => g.status !== "out").length);
  return board.windows
    .map((window) => {
      const mine = board.answers.filter((a) => a.window_id === window.id);
      const yes = mine.filter((a) => a.answer === "yes").length;
      const maybe = mine.filter((a) => a.answer === "maybe").length;
      const no = mine.filter((a) => a.answer === "no").length;
      const marks: (Answer | null)[] = [
        ...Array(yes).fill("yes"),
        ...Array(maybe).fill("maybe"),
        ...Array(no).fill("no"),
      ];
      while (marks.length < slots) marks.push(null);
      return { window, yes, maybe, no, marks };
    })
    .sort((a, b) => b.yes - a.yes || b.maybe - a.maybe || a.window.start_date.localeCompare(b.window.start_date));
}

// Names are stored in full ("Sam Rivera") and shown short on the board ("Sam R.") so same first names stay distinct.
export function splitName(name: string): { first: string; last: string } {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return { first: words[0] ?? "", last: words.slice(1).join(" ") };
}

export function shortName(name: string): string {
  const { first, last } = splitName(name);
  return last ? `${first} ${last.charAt(0).toUpperCase()}.` : first;
}

export function initials(name: string): string {
  const { first, last } = splitName(name);
  return (first.charAt(0) + last.charAt(0)).toUpperCase();
}

export function getToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string) {
  try {
    window.localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Private browsing can block storage; the answers are still saved.
  }
}

// The trip passcode a guest typed, remembered on their device so they only enter it once.
// Kept in memory too, so it still works for the visit when the browser blocks storage.
let passcodeInMemory: string | null = null;

export function getPasscode(): string | null {
  try {
    return window.localStorage.getItem(PASS_KEY) ?? passcodeInMemory;
  } catch {
    return passcodeInMemory;
  }
}

export function setPasscode(code: string) {
  passcodeInMemory = code;
  try {
    window.localStorage.setItem(PASS_KEY, code);
  } catch {}
}

export function clearToken() {
  try {
    window.localStorage.removeItem(TOKEN_KEY);
  } catch {}
}

// Dates tied for first (same yes and maybe counts). Empty until someone says yes.
export function leaders(ranked: Ranked[]): Set<string> {
  const top = ranked[0];
  if (!top || top.yes === 0) return new Set();
  return new Set(ranked.filter((r) => r.yes === top.yes && r.maybe === top.maybe).map((r) => r.window.id));
}

// Money as whole dollars when it is whole ("$150"), else with cents ("$150.50").
export function dollars(cents: number): string {
  const d = cents / 100;
  return "$" + (Number.isInteger(d) ? d.toLocaleString("en-US") : d.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
}

// "Fri, Dec 11" for a calendar date like "2026-12-11".
export function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][day]}, ${SHORT[m - 1]} ${d}`;
}

// The profile pieces the group needs before the trip: handicap, phone and travel.
export function profileGaps(p: Profile | null | undefined, checkedOff = false): string[] {
  if (checkedOff) return [];
  const gaps: string[] = [];
  if (!p || p.handicap_index === null) gaps.push("handicap");
  if (!p?.phone) gaps.push("phone");
  if (!p?.travel) gaps.push("travel plans");
  return gaps;
}

export function stepsLeft(board: Board, me: Me): number {
  const lockedId = board.trip.locked_window_id;
  const answer = lockedId ? me.answers?.[lockedId] ?? null : null;
  return (lockedId && answer !== "yes" ? 1 : 0) + (profileGaps(me.profile, me.profile_ok).length ? 1 : 0);
}

// Who is looking at the app on this device: a golfer (by their saved token), the signed-in
// organizer (and which golfer they are, once linked), or nobody yet.
export type Viewer =
  | { kind: "golfer"; me: Me }
  | { kind: "organizer"; me: Me | null }
  | { kind: "none" };

// Golfers who said yes to the locked date (the same count as "can go" and the progress meter).
export function confirmedCount(board: Board): number {
  const lockedId = board.trip.locked_window_id;
  if (!lockedId) return board.golfers.filter((g) => g.status === "in").length;
  return board.golfers.filter((g) => g.status !== "out" && board.answers.some((x) => x.golfer_id === g.id && x.window_id === lockedId && x.answer === "yes")).length;
}

// Each golfer's share of every cost line, given how many are splitting the shared ones.
export function costShare(lines: CostLine[], people: number) {
  const n = Math.max(people, 1);
  const share = (c: number, l: CostLine) => (l.split === "shared" ? Math.round(c / n / 100) * 100 : c);
  const rows = lines.filter((l) => l.label && l.cents > 0).map((l) => {
    const hi = l.cents_max && l.cents_max > l.cents ? l.cents_max : l.cents;
    return { ...l, hi, each: share(l.cents, l), eachMax: share(hi, l) };
  });
  return {
    rows,
    total: rows.reduce((sum, r) => sum + r.each, 0),
    totalMax: rows.reduce((sum, r) => sum + r.eachMax, 0),
    hasShared: rows.some((r) => r.split === "shared"),
  };
}

// The deposit: each golfer's share of the house and tee times if the whole field (all 12) comes.
// Worked out from the cost lines, so it moves with them; the final numbers settle in a true-up after the trip.
export function depositCents(trip: Board["trip"]): number {
  const full = costShare(trip.cost_lines ?? [], trip.max_golfers);
  // Rounded to an even hundred so it's easy to send ($901 becomes $900); the true-up covers the difference.
  const exact = full.totalMax || trip.deposit_cents || 0;
  return Math.round(exact / 10000) * 10000;
}

// "$1,002" or "$1,002–$1,057" when the low and high differ.
export function dollarRange(lo: number, hi: number): string {
  return hi > lo ? `${dollars(lo)}–${dollars(hi)}` : dollars(lo);
}

// Every golfer locked in has a deposit the organizer confirmed received on the Trip desk.
function committedDeposits(board: Board) {
  const lockedId = board.trip.locked_window_id;
  const inList = board.golfers.filter((g) => g.status !== "out" && board.answers.some((x) => x.golfer_id === g.id && x.window_id === lockedId && x.answer === "yes"));
  return inList.length > 0 && inList.every((g) => g.deposit === "confirmed");
}

// Road to the first tee: date locked, minimum headcount, house booked, deposits in, tee times booked.
export function roadProgress(board: Board) {
  const { trip, golfers, answers } = board;
  const lockedId = trip.locked_window_id;
  const yes = golfers.filter((g) => g.status !== "out" && answers.some((x) => x.golfer_id === g.id && x.window_id === lockedId && x.answer === "yes")).length;
  const steps = [
    { label: "Date", done: !!lockedId },
    { label: "Headcount", done: golfers.filter((g) => g.status !== "out").length >= (trip.min_golfers ?? 8) },
    { label: "House", done: !!trip.house_booked_at },
    { label: "Deposits", done: committedDeposits(board) },
    { label: "Tee times", done: !!trip.tees_booked_at },
  ];
  return { done: steps.filter((s) => s.done).length, total: steps.length, next: steps.find((s) => !s.done)?.label ?? null };
}
