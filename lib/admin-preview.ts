// Sample data for previewing the Trip desk locally (/admin?preview, development only).
// Never used in the live site.
const now = Date.now();
const ago = (mins: number) => new Date(now - mins * 60000).toISOString();

const windows = [
  { id: "w1", start_date: "2027-03-18", end_date: "2027-03-21" },
  { id: "w2", start_date: "2027-04-01", end_date: "2027-04-04" },
  { id: "w3", start_date: "2027-04-15", end_date: "2027-04-18" },
  { id: "w4", start_date: "2027-04-29", end_date: "2027-05-02" },
  { id: "w5", start_date: "2027-05-13", end_date: "2027-05-16" },
  { id: "w6", start_date: "2027-05-27", end_date: "2027-05-30" },
];
const people = ["Sam Rivera", "Drew Turner", "Marcus Lee", "Tyler Brooks", "Ben Carter", "Cole Hayes", "Jake Morgan"];
const golfers = people.map((name, i) => ({
  id: `g${i}`,
  name,
  status: (i === 5 ? "maybe" : i === 6 ? "invited" : "in") as "in" | "maybe" | "invited",
  token: `t${i}`,
  created_at: ago(3000 - i * 300),
  responded_at: i === 6 ? null : ago(2800 - i * 300),
}));
const pattern = ["nnyynn", "nyyymn", "nnyyny", "ymynnn", "nnyymn", "nnmynn"];
const answers = golfers.slice(0, 6).flatMap((g, i) =>
  windows.map((w, j) => ({ golfer_id: g.id, window_id: w.id, answer: ({ y: "yes", m: "maybe", n: "no" } as const)[pattern[i][j] as "y" | "m" | "n"] }))
);
const snap = (i: number) =>
  windows.map((w, j) => ({ start_date: w.start_date, end_date: w.end_date, answer: ({ y: "yes", m: "maybe", n: "no" } as const)[pattern[i][j] as "y" | "m" | "n"] }));

export function previewData() {
  return {
    trip: { id: "trip", name: "Scottsdale, Arizona", tagline: "Our Golf Trip · 2027", max_golfers: 8, locked_window_id: null, passcode: null },
    windows,
    golfers,
    board: {
      trip: { name: "Scottsdale, Arizona", tagline: "", max_golfers: 8, locked_window_id: null },
      windows,
      golfers: golfers.map((g) => ({ id: g.id, name: g.name, status: g.status })),
      answers,
    },
    notes: [
      { id: "n1", golfer_id: "g1", golfer_name: "Drew Turner", message: "Can we do a scramble Saturday afternoon? Also happy to drive 3 people.", created_at: ago(40), read_at: null, archived: false },
      { id: "n2", golfer_id: "g3", golfer_name: "Tyler Brooks", message: "Is Oaklawn on the table Friday night?", created_at: ago(400), read_at: ago(300), archived: false },
    ],
    activity: [
      { id: 9, golfer_id: "g1", golfer_name: "Drew Turner", actor: "golfer", action: "sent_feedback", details: { message: "Can we do a scramble Saturday afternoon? Also happy to drive 3 people." }, created_at: ago(40) },
      { id: 8, golfer_id: "g5", golfer_name: "Cole Hayes", actor: "golfer", action: "updated_answers", details: { status: "maybe", answers: snap(5), previous_answers: snap(4) }, created_at: ago(90) },
      { id: 7, golfer_id: null, golfer_name: null, actor: "organizer", action: "organizer_added_dates", details: { start_date: "2027-05-27", end_date: "2027-05-30" }, created_at: ago(200) },
      { id: 6, golfer_id: "g6", golfer_name: "Jake Morgan", actor: "organizer", action: "organizer_added_golfer", details: {}, created_at: ago(260) },
      { id: 5, golfer_id: "g3", golfer_name: "Tyler Brooks", actor: "golfer", action: "sent_feedback", details: { message: "Is Oaklawn on the table Friday night?" }, created_at: ago(400) },
      { id: 4, golfer_id: "g4", golfer_name: "Ben Carter", actor: "golfer", action: "joined", details: { status: "in", answers: snap(4) }, created_at: ago(900) },
      { id: 3, golfer_id: "g2", golfer_name: "Marcus Lee", actor: "golfer", action: "joined", details: { status: "in", answers: snap(2) }, created_at: ago(1500) },
      { id: 2, golfer_id: "g0", golfer_name: "Sam Rivera", actor: "system", action: "snapshot", details: { status: "in", answers: snap(0) }, created_at: ago(2000) },
    ],
  };
}
