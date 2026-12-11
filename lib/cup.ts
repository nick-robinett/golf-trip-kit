// The team tournament: the plan for the weekend's two championships. Edit rounds, courses and points here.
// Courses are proposed until tee times are booked (the booking date lives on the Trip desk and shows on Road to the first tee). Points are team championship points, not strokes.
// Thursday is just for fun: no points, and teams are drawn that night. Every points round is worth the same.
// Later, live scoring reads these rounds (format, allowance, points) to build the leaderboards.
export type Counts = "team" | "individual";

export type Round = {
  id: string;
  day: string;          // short chip, e.g. "Thu"
  when: string;         // e.g. "Morning" (the day chip shows the day)
  holes: number;
  title: string;        // what the round is called on the page
  format: string;       // how it's played
  course: string;       // proposed course
  courseNote: string;   // why this course, plus the drive from the house
  counts: Counts[];
  teamScore: string;    // how the round becomes a team result
  groups: string;       // who plays together
  allowance: string;    // handicap allowance
  points: [number, number, number]; // team points for 1st, 2nd, 3rd
  play?: "scramble" | "bestball" | "stableford" | "stroke"; // how the team score is worked out (lib/formats.ts)
  titleRound?: boolean; // the individual round played in flights (highlighted on the schedule)
};

export const ROUNDS: Round[] = [
  {
    id: "thu",
    day: "Thu",
    when: "About 5:30 PM",
    holes: 9,
    title: "Welcome scramble",
    format: "Ice breaker · 4-person scramble",
    course: "Course to be confirmed",
    courseNote: "A short or executive course is ideal · drive time",
    counts: [],
    teamScore: "",
    groups: "Whoever's in, mixed up for fun",
    allowance: "None · no individual scores kept, so arrive late and miss nothing",
    points: [0, 0, 0],
  },
  {
    id: "fri-am",
    day: "Fri",
    when: "Morning",
    holes: 18,
    title: "Opening round",
    format: "Stroke play + 4-person best ball",
    course: "Course to be confirmed",
    courseNote: "Something friendly to start · drive time",
    counts: ["individual", "team"],
    teamScore: "Best net score from your four on each hole",
    groups: "Your team, all four together",
    allowance: "Full course handicap, for your card and the best ball",
    points: [6, 4, 2],
  },
  {
    id: "fri-pm",
    day: "Fri",
    when: "Afternoon",
    holes: 18,
    title: "Partners round",
    format: "Stroke play + 2-person best ball",
    course: "Course to be confirmed",
    courseNote: "Why this course · drive time",
    counts: ["individual", "team"],
    teamScore: "Both pairs' best-ball nets, added",
    groups: "Your pair vs. a pair from another team",
    allowance: "Full course handicap, for your card and the best ball",
    points: [6, 4, 2],
  },
  {
    id: "sat-am",
    day: "Sat",
    when: "Morning",
    holes: 18,
    title: "Championship round",
    format: "Individual stroke play · flights",
    titleRound: true,
    course: "Course to be confirmed",
    courseNote: "Save the best course for the title round · drive time",
    counts: ["individual", "team"],
    teamScore: "Best 3 net scores on each team",
    groups: "Your flight, set by Friday's net totals: C off first, A last",
    allowance: "Full course handicap",
    points: [6, 4, 2],
  },
  {
    id: "sat-pm",
    day: "Sat",
    when: "Afternoon",
    holes: 18,
    title: "Final scramble",
    format: "4-person scramble · last shot at points",
    course: "Course to be confirmed",
    courseNote: "Shorter and fun for a scramble · drive time",
    counts: ["team"],
    teamScore: "",
    groups: "Your team",
    allowance: "None · straight score, with 3 drives each to keep it fair",
    points: [6, 4, 2],
  },
];

export const TOTAL_HOLES = ROUNDS.reduce((n, r) => n + r.holes, 0); // 81
export const INDIVIDUAL_HOLES = ROUNDS.filter((r) => r.counts.includes("individual")).reduce((n, r) => n + r.holes, 0); // 54
export const MAX_POINTS = ROUNDS.reduce((n, r) => n + r.points[0], 0); // 24
export const POINT_ROUNDS = ROUNDS.filter((r) => r.points[0] > 0).length; // 4

// Thursday night at the house: the teams get drawn, and the Cup starts Friday morning.
export const DRAW = {
  day: "Thu",
  when: "Night · at the house",
  title: "The team draw",
  note: "The three lowest handicaps are the captains. They pick teams snake-style, with everyone's handicap on the board so it stays even.",
};

// Flights for the championship round: set by everyone's net total after Friday's 36 holes, so each flight
// is the people you're actually racing (a low handicap having a rough Friday plays with others in the same spot).
export const FLIGHTS = [
  { id: "A", label: "A Flight", who: "Top 4 net after Friday", tee: "Off last" },
  { id: "B", label: "B Flight", who: "Next 4", tee: "Off second" },
  { id: "C", label: "C Flight", who: "Last 4", tee: "Off first" },
];

// The prizes. The team trophy is named in the trip setup (site.cup).
export const awards = (cupName: string) => [
  { name: cupName, who: "The winning team of four", note: "The traveling trophy. The big one." },
  { name: "Flight champions", who: "A, B and C", note: "Low 54-hole net in each flight · a keepsake each" },
  { name: "Low gross · Low net", who: "Whole field, 54 holes", note: "Name on the board and bragging rights" },
];
