"use client";

import Link from "next/link";
import { findDupes } from "@/lib/dupes";
import { ARRIVALS, arrivalLabel } from "@/lib/board";
import { useCallback, useEffect, useRef, useState } from "react";
import Backdrop, { Flag } from "@/components/Backdrop";
import { Badge } from "@/components/Brand";
import { ArchiveIcon, CheckIcon, ClockIcon, EyeIcon, ExitIcon, LinkIcon, LockIcon, TrashIcon } from "@/components/DeskIcons";
import { supabase } from "@/lib/supabase";
import { costShare, dollarRange, dollars, type CostLine, type House } from "@/lib/board";
import { TRIP_SLUG, type Answer, type Board, type DateWindow, type Status, addDays, rankWindows, shortName, windowDays, windowLabel } from "@/lib/board";
import { describe, when, type ActivityEntry, type FeedbackNote } from "@/lib/activity";
import { useSettings } from "@/components/Settings";
import { cupNumbers } from "@/lib/settings";
import { THEMES } from "@/lib/theme";
import { SignIn } from "@/components/setup/parts";
import { readListingLink } from "@/lib/organizer";

// The Trip desk's tabs, so it isn't one long page. Each section belongs to one.
const DESK_TABS = [
  { id: "golfers", label: "Golfers" },
  { id: "plan", label: "Plan" },
  { id: "cup", label: "The Cup" },
  { id: "messages", label: "Messages" },
  { id: "settings", label: "Settings" },
] as const;
type DeskTab = (typeof DESK_TABS)[number]["id"];

type Trip = {
  id: string; name: string; tagline: string; max_golfers: number; locked_window_id: string | null; passcode: string | null;
  house_booked_at?: string | null; tees_booked_at?: string | null; min_golfers?: number;
  rsvp_deadline?: string | null; cost_lines?: CostLine[]; deposit_cents?: number | null; deposit_due?: string | null;
  pay_note?: string | null; announcement?: string | null; announcement_at?: string | null; house?: House;
  captains?: string[] | null; // set by the organizer; empty = the three lowest handicaps
  teams?: { id: string; name: string }[]; // The Cup teams, named here after the Thursday draw
  settings?: Record<string, unknown>; // what Trip setup has saved (see lib/settings.ts)
};
type GolferRow = { id: string; name: string; status: Status; token: string; team?: string | null; created_at: string; responded_at: string | null; deposit_status?: "none" | "sent" | "confirmed"; profile_ok?: boolean; share_confirmed_at?: string | null; share_via?: string | null; profiles?: { handicap_index: number | null; phone: string | null; travel: string | null; arrival?: string | null; vehicle?: { car?: string; color?: string; plate?: string; plate_state?: string } | null } | null };
const STATUS_LABEL: Record<Status, string> = { invited: "Invited", in: "In", maybe: "Maybe", out: "Can't make it" };
const ANSWER_LABEL: Record<Answer, string> = { yes: "Yes", maybe: "Maybe", no: "No" };
const STATUS_ORDER: Record<Status, number> = { in: 0, maybe: 1, invited: 2, out: 3 };
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// Two-line column heading for the grid: "Mar" over "18–21".
const colHead = (w: DateWindow): [string, string] => {
  const [, m1, d1] = w.start_date.split("-").map(Number);
  const [, m2, d2] = w.end_date.split("-").map(Number);
  return m1 === m2 ? [MON[m1 - 1], `${d1}–${d2}`] : [`${MON[m1 - 1]}–${MON[m2 - 1]}`, `${d1}–${d2}`];
};
type Auth = "checking" | "signed-out" | "not-admin" | "admin";

export default function Admin() {
  const setup = useSettings();
  const { site: SITE } = setup;
  const [auth, setAuth] = useState<Auth>("checking");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const [trip, setTrip] = useState<Trip | null>(null);
  const [windows, setWindows] = useState<DateWindow[]>([]);
  const [golfers, setGolfers] = useState<GolferRow[]>([]);
  const [board, setBoard] = useState<Board | null>(null);
  const [notes, setNotes] = useState<FeedbackNote[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [activityLimit, setActivityLimit] = useState(20);
  const [who, setWho] = useState<string>("all");
  const [showArchived, setShowArchived] = useState(false);
  // The golfer or date tapped in the grid, whose options show under it.
  const [selected, setSelected] = useState<{ kind: "golfer" | "date"; id: string } | null>(null);
  // Duplicate pairs the organizer marked as different people (remembered on this device).
  const [keptPairs, setKeptPairs] = useState<string[]>([]);
  useEffect(() => {
    try { setKeptPairs(JSON.parse(localStorage.getItem("desk:kept-pairs") ?? "[]")); } catch {}
  }, []);

  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [newName, setNewName] = useState("");
  // Drafts for the organizer's money, deadline, announcement and house forms.
  const [lines, setLines] = useState<{ label: string; amount: string; split: "shared" | "each"; note?: string | null }[]>([]);
  const [deadline, setDeadline] = useState("");
  const [depositDue, setDepositDue] = useState("");
  const [teamNames, setTeamNames] = useState<string[]>(["Team 1", "Team 2", "Team 3"]);
  const [announce, setAnnounce] = useState("");
  const [house, setHouse] = useState<House>({});
  const [readingLink, setReadingLink] = useState(false);
  const [linked, setLinked] = useState(true); // is the organizer on the trip as a golfer?
  const [tab, setTab] = useState<DeskTab>("golfers");
  // Opens a tab and brings one of its sections into view (the stats, the checklist and links use this).
  const show = (t: DeskTab, id?: string) => {
    setTab(t);
    const q = new URLSearchParams(window.location.search);
    q.set("tab", t);
    window.history.replaceState(null, "", `/admin?${q.toString().replace(/=(?=&|$)/g, "")}`);
    if (id) window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get("tab");
    if (DESK_TABS.some((d) => d.id === want)) setTab(want as DeskTab);
  }, []);
  const fillDrafts = (t: Trip) => {
    setLines((t.cost_lines ?? []).map((l) => ({ label: l.label, amount: l.cents_max && l.cents_max > l.cents ? `${l.cents / 100}-${l.cents_max / 100}` : String(l.cents / 100), split: l.split === "shared" ? "shared" : "each", note: l.note ?? null })));
    setDeadline(t.rsvp_deadline ?? "");
    setDepositDue(t.deposit_due ?? "");
    setTeamNames([0, 1, 2].map((i) => t.teams?.[i]?.name ?? `Team ${i + 1}`));
    setAnnounce(t.announcement ?? "");
    setHouse(t.house ?? {});
  };
  const [settings, setSettings] = useState({ name: "", tagline: "", max: "12", min: "8", passcode: "" });

  // Local-only preview with sample data (/admin?preview). The check is false in production builds.
  const preview = useRef(false);

  const say = (text: string) => {
    setToast(text);
    window.setTimeout(() => setToast(""), 2500);
  };

  const load = useCallback(async () => {
    const t = await supabase.from("trips").select("*").eq("slug", TRIP_SLUG).single();
    if (t.error || !t.data) {
      setError(t.error?.message || "Couldn't load the trip.");
      return;
    }
    const tripRow = t.data as Trip;
    supabase.rpc("admin_me").then(({ data }) => setLinked(!!data));
    const [w, g, b, fb, act] = await Promise.all([
      supabase.from("date_windows").select("*").eq("trip_id", tripRow.id).order("start_date"),
      supabase.from("golfers").select("*, profiles(handicap_index, phone, travel, arrival, vehicle)").eq("trip_id", tripRow.id).order("created_at"),
      supabase.rpc("get_board", { p_slug: TRIP_SLUG, p_passcode: null }), // the organizer is let through without it
      supabase.from("feedback").select("*, feedback_votes(count)").eq("trip_id", tripRow.id).order("created_at", { ascending: false }),
      supabase.from("activity_log").select("*").eq("trip_id", tripRow.id).order("created_at", { ascending: false }).limit(500),
    ]);
    setNotes((fb.data as FeedbackNote[]) ?? []);
    setActivity((act.data as ActivityEntry[]) ?? []);
    setTrip(tripRow);
    fillDrafts(tripRow);
    setSettings({ name: tripRow.name, tagline: tripRow.tagline, max: String(tripRow.max_golfers), min: String(tripRow.min_golfers ?? 8), passcode: tripRow.passcode ?? "" });
    setWindows((w.data as DateWindow[]) ?? []);
    setGolfers((g.data as GolferRow[]) ?? []);
    setBoard((b.data as Board) ?? null);
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" && new URLSearchParams(window.location.search).has("preview")) {
      preview.current = true;
      import("@/lib/admin-preview").then(({ previewData }) => {
        const d = previewData();
        // ?preview&ready shows the desk as it is once the trip is set up (past the "getting ready" checklist).
        if (new URLSearchParams(window.location.search).has("ready")) {
          Object.assign(d.trip, { settings: { site: {}, rounds: [] }, cost_lines: [{ label: "House", cents: 360000, split: "shared" }], deposit_due: "2027-02-01" });
        }
        setTrip(d.trip);
        fillDrafts(d.trip as Trip);
        setSettings({ name: d.trip.name, tagline: d.trip.tagline, max: String(d.trip.max_golfers), min: "8", passcode: "" });
        setWindows(d.windows);
        setGolfers(d.golfers);
        setBoard(d.board as Board);
        setNotes(d.notes);
        setActivity(d.activity as ActivityEntry[]);
        setAuth("admin");
      });
      return;
    }
    const check = async (signedIn: boolean) => {
      if (!signedIn) {
        setAuth("signed-out");
        return;
      }
      const { data } = await supabase.rpc("claim_admin");
      if (data === true) {
        setAuth("admin");
        load();
      } else {
        setAuth("not-admin");
      }
    };
    supabase.auth.getSession().then(({ data }) => check(!!data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") window.setTimeout(() => check(!!session), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [load]);

  // Runs a change, shows any error, then refreshes the lists.
  // Rebuilds the Area map around the house and the courses (see app/api/map). Runs in the background.
  async function rebuildMap() {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) fetch("/api/map", { method: "POST", headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
  }

  async function run(change: PromiseLike<{ error: { message: string; code?: string } | null }>, done?: string) {
    setError("");
    if (preview.current) {
      if (done) say(done + " (preview only)");
      return;
    }
    const { error } = await change;
    if (error) {
      setError(error.code === "23505" ? "That name is already on the list." : error.message);
      return;
    }
    if (done) say(done);
    load();
  }

  async function copy(text: string, done: string) {
    try {
      await navigator.clipboard.writeText(text);
      say(done);
    } catch {
      window.prompt("Copy this", text);
    }
  }

  if (auth === "checking") {
    return (<><Backdrop photo="scene" only deep /><div className="loading">One moment…</div></>);
  }

  if (auth === "signed-out" || auth === "not-admin") return <SignIn auth={auth} back="/admin" title="Sign in" />;

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const counts = new Map((board ? rankWindows(board) : []).map((r) => [r.window.id, r]));
  const unread = notes.filter((n) => !n.read_at && !n.archived).length;
  const visibleNotes = notes.filter((n) => showArchived || !n.archived);
  const showHistory = (id: string) => {
    setWho(id);
    setActivityLimit(20);
    document.getElementById("activity")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const inCount = golfers.filter((g) => g.status === "in").length;
  const leader = board ? rankWindows(board)[0] : null;
  const locked = windows.find((w) => w.id === trip?.locked_window_id) ?? null;
  const lastActivity = activity[0] ?? null;
  const visibleActivity = activity.filter((e) => (who === "all" ? true : who === "organizer" ? e.actor === "organizer" : e.golfer_id === who));
  const lockedId = trip?.locked_window_id ?? null;
  // Each golfer's own steps, which the organizer can check off for them.
  // A golfer's deposit: not yet, sent (on its way), or received (counts in the Clubhouse).
  // Sent or received also clears the golfer's "Send your deposit" card; "not yet" brings it back.
  type DepositState = "none" | "sent" | "received";
  const depositState = (g: GolferRow): DepositState => (g.deposit_status === "confirmed" ? "received" : g.share_confirmed_at ? "sent" : "none");
  const setDeposit = async (g: GolferRow, to: DepositState) => {
    const wantSent = to !== "none";
    if (wantSent !== !!g.share_confirmed_at) {
      const res = await supabase.rpc("admin_set_share", { p_golfer_id: g.id, p_confirmed: wantSent });
      if (res.error) return res;
    }
    return supabase.from("golfers").update({ deposit_status: to === "received" ? "confirmed" : "none", deposit_updated_at: new Date().toISOString() }).eq("id", g.id);
  };
  const DEPOSIT_DONE: Record<DepositState, string> = { none: "deposit marked not sent", sent: "deposit marked sent", received: "deposit received" };

  // Remove a golfer (and their date answers) in one step, from anywhere on the desk.
  const removeGolfer = (g: GolferRow) => {
    if (!window.confirm(`Remove ${g.name}? Their date answers go too. This can't be undone.`)) return;
    run(supabase.from("golfers").delete().eq("id", g.id), `${g.name} removed`);
    if (selected?.kind === "golfer" && selected.id === g.id) setSelected(null);
  };
  // Likely double sign-ups (same person, slightly different spelling). "Keep both" hides a pair on this device.
  const pairKey = (a: GolferRow, b: GolferRow) => [a.id, b.id].sort().join(":");
  const keepBoth = (k: string) => {
    const next = [...keptPairs, k];
    setKeptPairs(next);
    try { localStorage.setItem("desk:kept-pairs", JSON.stringify(next)); } catch {}
  };
  const dupes = findDupes(golfers).filter(([a, b]) => !keptPairs.includes(pairKey(a, b)));

  // Thursday arrivals: who's at the house in time for the welcome scramble.
  const goingList = golfers.filter((g) => g.status === "in" || g.status === "maybe");
  const byArrival = ARRIVALS.map((w) => ({ ...w, people: goingList.filter((g) => g.profiles?.arrival === w.id) }));
  const scrambleCount = byArrival.filter((w) => w.scramble).reduce((n, w) => n + w.people.length, 0);
  const noArrival = goingList.filter((g) => !g.profiles?.arrival);

  // Team captains: the three lowest handicaps among everyone going, unless the organizer swapped someone.
  const hcpOf = (g: GolferRow) => g.profiles?.handicap_index ?? null;
  const pool = [...goingList].sort((x, y) => (hcpOf(x) ?? 99) - (hcpOf(y) ?? 99));
  const autoCaptains = pool.filter((g) => hcpOf(g) !== null).slice(0, 3);
  const chosen = (trip?.captains ?? []).map((id) => pool.find((g) => g.id === id)).filter((g): g is GolferRow => !!g);
  const captains = trip?.captains?.length
    ? [...chosen, ...autoCaptains.filter((g) => !chosen.includes(g))].slice(0, 3)
    : autoCaptains;
  const captainsSet = !!trip?.captains?.length;
  const swapCaptain = (slot: number, id: string) => {
    const next = captains.map((g) => g.id);
    next[slot] = id;
    const g = pool.find((x) => x.id === id);
    run(supabase.from("trips").update({ captains: [...new Set(next)] }).eq("id", trip!.id), g ? `${g.name} is a captain` : "Captains updated");
  };
  const hcpLabel = (g: GolferRow) => (hcpOf(g) === null ? "no handicap yet" : `${hcpOf(g)! < 0 ? "+" + Math.abs(hcpOf(g)!) : hcpOf(g)} hcp`);

  // Gate guest passes: everyone on the trip who's driving, with the car they entered on their profile.
  const drivers = golfers.filter((g) => g.status !== "out" && g.profiles?.travel === "driving");
  const carLine = (g: GolferRow) => {
    const v = g.profiles?.vehicle ?? {};
    const car = [v.color, v.car].filter(Boolean).join(" ");
    const plate = [v.plate_state, v.plate].filter(Boolean).join(" ");
    return [car, plate].filter(Boolean).join(" · ");
  };
  const withCar = drivers.filter((g) => carLine(g));
  const passText = drivers.map((g) => [g.name, carLine(g) || "car details to come", g.profiles?.arrival ? `arriving ${arrivalLabel(g.profiles.arrival)}` : ""].filter(Boolean).join(" · ")).join("\n");
  const profileFilled = (g: GolferRow) => !!g.profiles && g.profiles.handicap_index !== null && !!g.profiles.phone && !!g.profiles.travel;
  const answerFor = (id: string) => (board?.answers ?? []).find((a) => a.golfer_id === id && a.window_id === lockedId)?.answer ?? null;
  const checklist = golfers.filter((g) => g.status !== "out");
  const allSet = checklist.filter((g) => answerFor(g.id) === "yes" && (profileFilled(g) || g.profile_ok)).length;
  const saidYes = (id: string) => (board?.answers ?? []).some((a) => a.golfer_id === id && a.window_id === lockedId && a.answer === "yes");
  const confirmedNow = golfers.filter((g) => g.status !== "out" && saidYes(g.id)).length;
  const shareNow = costShare(trip?.cost_lines ?? [], confirmedNow);
  const moneyMeta = shareNow.rows.length ? `Deposit ${dollars(costShare(trip?.cost_lines ?? [], trip?.max_golfers ?? 12).totalMax)} (all ${trip?.max_golfers ?? 12}) · about ${dollarRange(shareNow.total, shareNow.totalMax)} at ${confirmedNow} confirmed` : "No costs yet";
  const statusCounts = { in: inCount, maybe: golfers.filter((g) => g.status === "maybe").length, invited: golfers.filter((g) => g.status === "invited").length };
  // Grid: golfers down the side (in, maybe, invited, out), dates across in calendar order.
  const rows = [...golfers].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.created_at.localeCompare(b.created_at));
  const cols = [...windows].sort((a, b) => a.start_date.localeCompare(b.start_date));
  const answerMap = new Map((board?.answers ?? []).map((a) => [a.golfer_id + ":" + a.window_id, a.answer as Answer]));
  const answerOf = (g: string, w: string) => answerMap.get(g + ":" + w) ?? null;
  const leaderId = leader && leader.yes > 0 ? leader.window.id : null;
  const toggle = (kind: "golfer" | "date", id: string) => setSelected(selected?.kind === kind && selected.id === id ? null : { kind, id });
  const selGolfer = selected?.kind === "golfer" ? golfers.find((g) => g.id === selected.id) ?? null : null;
  const selDate = selected?.kind === "date" ? windows.find((w) => w.id === selected.id) ?? null : null;

  // What's left before the trip is ready to run (the desk's first section until it's all done).
  const savedKeys = Object.keys(trip?.settings ?? {});
  const has = (k: string) => savedKeys.includes(k);
  const go = (href: string, label = "Set up") => href.startsWith("#")
    ? <button type="button" className="desk-link" onClick={() => show("plan", href.slice(1))}>{label}</button>
    : <Link className="desk-link" href={href}>{label}</Link>;
  const todo = [
    { label: "Name your trip", done: has("site"), why: "Its name, where you're going and your first name.", action: go("/setup?step=names") },
    { label: "Dates to vote on", done: windows.length > 0 && has("site"), why: "Two or three weekends the group picks from.", action: go("/setup?step=group") },
    { label: "Plan the golf", done: has("rounds"), why: "The rounds and how the Cup is scored. A starter plan is there if you skip it.", action: go("/setup?step=schedule") },
    { label: "Add the costs", done: (trip?.cost_lines ?? []).length > 0, why: "Lodging and green fees, so everyone sees their share.", action: go("#money", "Add") },
    { label: "Set when deposits are due", done: !!trip?.deposit_due, why: "Golfers see the date on their checklist.", action: go("#road", "Set") },
    { label: "You're on the trip", done: linked, why: "Join like everyone else, so you count in the field.", action: go("/welcome", "Join") },
    { label: "Invite the group", done: golfers.length > 1, always: true, why: "Send everyone the link. They join with just their name.",
      action: <button type="button" className="desk-link" onClick={() => copy(`${origin}/welcome`, "Invite link copied. Send it to the group.")}>Copy link</button> },
  ];
  const ready = todo.every((t) => t.done);
  const extras = [
    { step: "look", label: "Colors & logo", done: has("theme") },
    { step: "courses", label: "Scorecards", done: has("courses") },
    { step: "lodging", label: "Lodging", done: has("lodging") },
  ];

  return (
    <div className="desk">
      <header className="desk-bar">
        <Link href="/" className="logo-link" aria-label={`${SITE.name} home`}><Badge size={30} /></Link>
        <div className="desk-bar-title">
          <span className="desk-eyebrow">Organizer</span>
          <span className="desk-title">Trip desk</span>
        </div>
        <div className="desk-tools">
          <button className="desk-icon" aria-label="Copy trip link" title="Copy trip link" onClick={() => copy(origin, "Trip link copied")}><LinkIcon /></button>
          <Link className="desk-icon" aria-label="View the trip" title="View the trip" href="/"><EyeIcon /></Link>
          <button className="desk-icon" aria-label="Sign out on this device" title="Sign out on this device" onClick={() => supabase.auth.signOut({ scope: "local" })}><ExitIcon /></button>
        </div>
      </header>

      <main className="desk-main">
        {error && <p className="error">{error}</p>}

        <div className="desk-stats">
          <a className="desk-stat" href="#field" onClick={(e) => { e.preventDefault(); show("golfers", "field"); }}>
            <span>In the field</span>
            <b>{inCount}<small>/{trip?.max_golfers ?? "–"}</small></b>
          </a>
          <a className="desk-stat" href="#field" onClick={(e) => { e.preventDefault(); show("golfers", "field"); }}>
            <span>{locked ? "Locked" : "Leading"}</span>
            <b className="date">{locked ? windowLabel(locked) : leader && leader.yes > 0 ? windowLabel(leader.window) : "—"}</b>
          </a>
          <a className={unread > 0 ? "desk-stat alert" : "desk-stat"} href="#feedback" onClick={(e) => { e.preventDefault(); show("messages", "feedback"); }}>
            <span>New ideas</span>
            <b>{unread}</b>
          </a>
          <a className="desk-stat" href="#activity" onClick={(e) => { e.preventDefault(); show("messages", "activity"); }}>
            <span>Last activity</span>
            <b className="time">{lastActivity ? when(lastActivity.created_at) : "—"}</b>
          </a>
        </div>

        {!ready && (
          // Until the basics are done, the desk opens with what's left, in order. The rest of the desk
          // (teams, arrivals, passes…) stays out of the way until there's a group to run.
          <section id="ready" className="desk-sec desk-ready">
            <div className="desk-head">
              <h2>Getting your trip ready</h2>
              <span className="desk-meta">{todo.filter((t) => t.done).length} of {todo.length} done</span>
            </div>
            <ol className="desk-list">
              {todo.map((t) => (
                <li key={t.label} className="desk-row">
                  <div className="desk-row-top">
                    <span className={t.done ? "road-check on" : "road-check"} aria-hidden="true">{t.done ? "✓" : ""}</span>
                    <span className="desk-name">{t.label}</span>
                    {(!t.done || t.always) && t.action}
                  </div>
                  {!t.done && <p className="desk-sub muted">{t.why}</p>}
                </li>
              ))}
            </ol>
            <p className="desk-sub muted">Nice to have, any time: {extras.map((x, i) => (
              <span key={x.step}>{i > 0 && " · "}<Link className="desk-link" href={`/setup?step=${x.step}`}>{x.label}</Link>{x.done ? " ✓" : ""}</span>
            ))}</p>
          </section>
        )}

        <nav className="desk-tabs" aria-label="Trip desk">
          {DESK_TABS.map((d) => (
            <button key={d.id} type="button" className={tab === d.id ? "desk-tab on" : "desk-tab"} aria-current={tab === d.id ? "page" : undefined} onClick={() => show(d.id)}>
              {d.label}
              {d.id === "messages" && unread > 0 && <span className="desk-tab-count">{unread}</span>}
              {d.id === "golfers" && dupes.length > 0 && ready && <span className="desk-tab-count">!</span>}
            </button>
          ))}
        </nav>

        {tab === "cup" && !ready && (
          <p className="desk-empty desk-sec">Captains and teams open here once the trip is ready and the group has joined.</p>
        )}

        {ready && <section id="setup" hidden={tab !== "settings"} className="desk-sec">
          <div className="desk-head">
            <h2>Trip setup</h2>
            <span className="desk-meta">{setup.saved ? "Names, look, schedule, scorecards, map" : "Still the starter details"}</span>
          </div>
          {!setup.saved && (
            <div className="desk-setup-cta">
              <p>Your site still shows the starter names and plan. A few short steps make it yours.</p>
              <Link className="desk-btn solid" href="/setup">Set up your trip</Link>
            </div>
          )}
          {setup.saved && (
            <ul className="desk-list">
              {[
                { step: "names", label: "Names", sub: `${SITE.name} · ${SITE.place} ${SITE.year}` },
                { step: "look", label: "Look", sub: `${THEMES.find((t) => t.id === setup.theme.preset)?.label ?? "Midnight"} colors${setup.theme.accent ? " with your accent" : ""}${setup.theme.logo ? " · your logo" : ""}` },
                { step: "group", label: "Group & dates", sub: `${trip?.max_golfers ?? "–"} spots · ${windows.length} date option${windows.length === 1 ? "" : "s"}` },
                { step: "schedule", label: "Schedule", sub: `${setup.rounds.length} rounds · ${cupNumbers(setup.rounds).maxPoints} points to win` },
                { step: "courses", label: "Scorecards", sub: setup.courses.map((c) => c.name).join(", ") },
                { step: "lodging", label: "Lodging example", sub: setup.lodging.name },
              ].map((r) => (
                <li key={r.step} className="desk-row">
                  <div className="desk-row-top">
                    <span className="desk-name">{r.label}</span>
                    <Link className="desk-link" href={`/setup?step=${r.step}`}>Edit</Link>
                  </div>
                  <p className="desk-sub muted">{r.sub}</p>
                </li>
              ))}
            </ul>
          )}
        </section>}

        {ready && (
        <section id="announce" hidden={tab !== "messages"} className="desk-sec">
          <div className="desk-head">
            <h2>Announcement</h2>
            <span className="desk-meta">{trip?.announcement ? "Pinned in the Clubhouse" : "Nothing pinned"}</span>
          </div>
          <form
            className="desk-form"
            onSubmit={(e) => {
              e.preventDefault();
              const text = announce.trim();
              if (!text) { setError("Write the announcement first."); return; }
              run(supabase.from("trips").update({ announcement: text, announcement_at: new Date().toISOString() }).eq("id", trip!.id), "Posted. Everyone sees it in the Clubhouse.");
            }}
          >
            <textarea className="desk-input desk-textarea" rows={3} maxLength={400} value={announce} placeholder="e.g. House is booked! Tee times are next." onChange={(e) => setAnnounce(e.target.value)} aria-label="Announcement" />
            <div className="desk-actions">
              <button className="desk-btn solid" type="submit">{trip?.announcement ? "Update" : "Post"}</button>
              {trip?.announcement && (
                <button className="desk-btn" type="button" onClick={() => { setAnnounce(""); run(supabase.from("trips").update({ announcement: null, announcement_at: null }).eq("id", trip!.id), "Announcement cleared"); }}>Clear</button>
              )}
            </div>
          </form>
        </section>
        )}

        <section id="money" hidden={tab !== "plan"} className="desk-sec">
          <div className="desk-head">
            <h2>Cost per golfer</h2>
            <span className="desk-meta">{moneyMeta}</span>
          </div>
          <form
            className="desk-form"
            onSubmit={(e) => {
              e.preventDefault();
              // An amount can be a range like "3500-4000".
              const parsed = lines.filter((l) => l.label.trim() || l.amount.trim()).map((l) => {
                const [lo, hi] = l.amount.replace(/[$,\s]/g, "").split(/[-–]/).map(Number);
                const cents = Math.round(lo * 100);
                const max = hi ? Math.round(hi * 100) : null;
                return { label: l.label.trim(), cents, cents_max: max && max > cents ? max : null, split: l.split, note: l.note ?? null };
              });
              if (parsed.some((l) => !l.label || !Number.isFinite(l.cents) || l.cents <= 0)) { setError("Each cost line needs a name and an amount over $0, like 180 or 3500-4000."); return; }
              run(supabase.from("trips").update({ cost_lines: parsed }).eq("id", trip!.id), "Costs saved. Golfers see their share now.");
            }}
          >
            <p className="desk-sub muted">"Split" divides a group total by everyone confirmed (the house). "Each" is the same for every golfer (green fees). Food and drinks are left out; they're split after the trip.</p>
            {lines.map((l, i) => (
              <div key={i} className="desk-cost-row">
                <input className="desk-input" value={l.label} placeholder="e.g. Lodging, 3 nights" maxLength={40} aria-label={`Cost line ${i + 1} name`}
                  onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                <input className="desk-input" value={l.amount} inputMode="decimal" placeholder="$ or 3500-4000" aria-label={`Cost line ${i + 1} amount in dollars, or a range`}
                  onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
                <select className="desk-select" value={l.split} aria-label={`Cost line ${i + 1}: split or each`}
                  onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, split: e.target.value as "shared" | "each" } : x)))}>
                  <option value="shared">Split</option>
                  <option value="each">Each</option>
                </select>
                <button type="button" className="desk-icon sm danger" aria-label={`Remove cost line ${i + 1}`} onClick={() => setLines(lines.filter((_, j) => j !== i))}><TrashIcon /></button>
              </div>
            ))}
            <button type="button" className="desk-btn" onClick={() => setLines([...lines, { label: "", amount: "", split: "each" }])}>Add a cost line</button>
            <button className="desk-btn solid" type="submit">Save costs</button>
          </form>
        </section>

        <section id="road" hidden={tab !== "plan"} className="desk-sec">
          <div className="desk-head">
            <h2>Road to the first tee</h2>
            <span className="desk-meta">Golfers see these in the Clubhouse</span>
          </div>
          <ul className="desk-list">
            {([["house_booked_at", "House booked"], ["tees_booked_at", "Tee times booked"]] as const).map(([field, label]) => {
              const at = trip?.[field] ?? null;
              return (
                <li key={field} className="desk-row">
                  <div className="desk-row-top">
                    <span className={at ? "road-check on" : "road-check"} aria-hidden="true">{at ? "✓" : ""}</span>
                    <span className="desk-name">{label}</span>
                    <span className="desk-time">{at ? when(at) : "Not yet"}</span>
                    <button
                      className={at ? "desk-btn" : "desk-btn solid"}
                      onClick={() => run(supabase.from("trips").update({ [field]: at ? null : new Date().toISOString() }).eq("id", trip!.id), at ? `${label}: undone` : `${label}. The group can see it.`)}
                    >
                      {at ? "Undo" : "Mark done"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <form
            className="desk-inline"
            onSubmit={(e) => { e.preventDefault(); run(supabase.from("trips").update({ rsvp_deadline: deadline || null }).eq("id", trip!.id), deadline ? "Booking date set" : "Booking date cleared"); }}
          >
            <label className="desk-inline-label">Book house and tee times by<input className="desk-input" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></label>
            <button className="desk-btn solid" type="submit">Save</button>
          </form>
          <form
            className="desk-inline"
            onSubmit={(e) => { e.preventDefault(); run(supabase.from("trips").update({ deposit_due: depositDue || null }).eq("id", trip!.id), depositDue ? "Deposit date set" : "Deposit date cleared"); }}
          >
            <label className="desk-inline-label">Deposits due by<input className="desk-input" type="date" value={depositDue} onChange={(e) => setDepositDue(e.target.value)} /></label>
            <button className="desk-btn solid" type="submit">Save</button>
          </form>
          <details className="desk-details">
            <summary>Booked house details {trip?.house?.name ? `· ${trip.house.name}` : ""}</summary>
            <form
              className="desk-form"
              onSubmit={(e) => {
                e.preventDefault();
                const clean = Object.fromEntries(Object.entries(house).map(([k, v]) => [k, (v ?? "").trim()]).filter(([, v]) => v));
                run(supabase.from("trips").update({ house: clean }).eq("id", trip!.id), "House details saved. They show on the Lodging tab once it's marked booked.")
                  .then(() => { if (clean.address) rebuildMap(); }); // the map centers on the house and measures drives from it
              }}
            >
              <label>House name<input className="desk-input" value={house.name ?? ""} maxLength={80} onChange={(e) => setHouse({ ...house, name: e.target.value })} /></label>
              <label>Address<input className="desk-input" value={house.address ?? ""} maxLength={160} onChange={(e) => setHouse({ ...house, address: e.target.value })} /></label>
              <div className="desk-form-row">
                <label>Check-in<input className="desk-input" value={house.checkin ?? ""} maxLength={60} placeholder="Thu, Apr 1 · 4 PM" onChange={(e) => setHouse({ ...house, checkin: e.target.value })} /></label>
                <label>Check-out<input className="desk-input" value={house.checkout ?? ""} maxLength={60} placeholder="Sun, Apr 4 · 11 AM" onChange={(e) => setHouse({ ...house, checkout: e.target.value })} /></label>
              </div>
              <label>Listing link
                <div className="desk-inline">
                  <input className="desk-input" type="url" value={house.link ?? ""} maxLength={300} placeholder="https://www.airbnb.com/rooms/…" onChange={(e) => setHouse({ ...house, link: e.target.value })} />
                  <button type="button" className="desk-btn" disabled={!house.link?.trim() || readingLink} onClick={async () => {
                    setReadingLink(true);
                    try {
                      const l = await readListingLink(house.link!.trim());
                      setHouse({ ...house, name: house.name?.trim() ? house.name : l.name, link: l.link });
                      say("Filled in from " + l.site + ". Add the address (listings keep it private until you book), then save.");
                    } catch (e) { say((e as Error).message); }
                    setReadingLink(false);
                  }}>{readingLink ? "Reading…" : "Fill in"}</button>
                </div>
              </label>
              <label>Good to know<textarea className="desk-input desk-textarea" rows={3} maxLength={400} value={house.notes ?? ""} placeholder="Door code comes the week before. Parking for 4 cars." onChange={(e) => setHouse({ ...house, notes: e.target.value })} /></label>
              <button className="desk-btn solid" type="submit">Save house details</button>
            </form>
          </details>
        </section>

        <section id="field" hidden={tab !== "golfers"} className="desk-sec">
          <div className="desk-head">
            <h2>Golfers &amp; dates</h2>
            <span className="desk-meta">{locked ? "Locked: " + windowLabel(locked) : `${statusCounts.in} in · ${statusCounts.maybe} maybe · ${statusCounts.invited} invited`}</span>
          </div>
          <div className="fg-legend" aria-hidden="true">
            <span><i className="fg-mark yes"><CheckIcon /></i>Yes</span>
            <span><i className="fg-mark maybe">?</i>Maybe</span>
            <span><i className="fg-mark no">×</i>No</span>
            <span className="fg-hint">Tap a name or date for options</span>
          </div>
          <div className="fg-wrap">
            <table className="fg">
              <thead>
                <tr>
                  <th className="fg-corner" scope="col">Golfer</th>
                  {cols.map((w) => {
                    const [mon, days] = colHead(w);
                    const cls = ["fg-col", trip?.locked_window_id === w.id ? "locked" : "", leaderId === w.id ? "lead" : "", selected?.kind === "date" && selected.id === w.id ? "sel" : ""].join(" ");
                    return (
                      <th key={w.id} className={cls} scope="col">
                        <button type="button" onClick={() => toggle("date", w.id)} aria-label={`Options for ${windowLabel(w)}`}>
                          {trip?.locked_window_id === w.id && <LockIcon />}
                          <span>{mon}</span><b>{days}</b>
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map((g) => (
                  <tr key={g.id} className={(selected?.kind === "golfer" && selected.id === g.id ? "sel " : "") + "s-" + g.status}>
                    <th scope="row" className="fg-name">
                      <button type="button" onClick={() => toggle("golfer", g.id)} title={g.name}>
                        <i className={"fg-status s-" + g.status} aria-label={STATUS_LABEL[g.status]} />
                        {shortName(g.name)}
                      </button>
                    </th>
                    {cols.map((w) => {
                      const a = answerOf(g.id, w.id);
                      return (
                        <td key={w.id} className={trip?.locked_window_id === w.id ? "locked" : ""} aria-label={`${g.name}, ${windowLabel(w)}: ${a ? ANSWER_LABEL[a] : "No answer"}`}>
                          {a === "yes" ? <i className="fg-mark yes"><CheckIcon /></i> : a === "maybe" ? <i className="fg-mark maybe">?</i> : a === "no" ? <i className="fg-mark no">×</i> : <i className="fg-mark none">·</i>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr><td className="desk-empty" colSpan={cols.length + 1}>Nobody yet. Share the trip link or add someone below.</td></tr>
                )}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" className="fg-name fg-total">Can go</th>
                  {cols.map((w) => {
                    const c = counts.get(w.id);
                    return (
                      <td key={w.id} className={trip?.locked_window_id === w.id ? "locked" : ""}>
                        <b>{c?.yes ?? 0}</b>
                        {(c?.maybe ?? 0) > 0 && <small>+{c!.maybe}?</small>}
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            </table>
          </div>

          {selGolfer && (
            <div className="fg-panel">
              <div className="desk-row-top">
                <span className="desk-name">{selGolfer.name}</span>
                <select
                  className="desk-select"
                  aria-label={`Status for ${selGolfer.name}`}
                  value={selGolfer.status}
                  onChange={(e) => run(supabase.from("golfers").update({ status: e.target.value }).eq("id", selGolfer.id), "Status updated")}
                >
                  <option value="invited">Invited</option>
                  <option value="in">In</option>
                  <option value="maybe">Maybe</option>
                  <option value="out">Out</option>
                </select>
              </div>
              <div className="desk-time">{selGolfer.responded_at ? "Answered " + when(selGolfer.responded_at) : "Added " + when(selGolfer.created_at)}</div>
              <div className="desk-actions">
                <button className="desk-btn" onClick={() => showHistory(selGolfer.id)}><ClockIcon />History</button>
                <Link className="desk-btn" href={`/profile?g=${selGolfer.id}`}><EyeIcon />Profile</Link>
                <button className="desk-btn" onClick={() => copy(`${origin}/?g=${selGolfer.token}`, `Invite link for ${selGolfer.name} copied`)}><LinkIcon />Invite link</button>
                <button className="desk-btn danger" onClick={() => removeGolfer(selGolfer)}><TrashIcon />Remove</button>
              </div>
            </div>
          )}

          {selDate && (
            <div className="fg-panel">
              <div className="desk-row-top">
                <span className="desk-name">{windowLabel(selDate)}</span>
                <span className="desk-tally"><b>{counts.get(selDate.id)?.yes ?? 0}</b> yes{counts.get(selDate.id)?.maybe ? ` · ${counts.get(selDate.id)!.maybe} maybe` : ""}</span>
              </div>
              <div className="desk-time">{windowDays(selDate)}{leaderId === selDate.id ? " · Leading" : ""}</div>
              <div className="desk-actions">
                {trip?.locked_window_id === selDate.id ? (
                  <button className="desk-btn" onClick={() => run(supabase.from("trips").update({ locked_window_id: null }).eq("id", trip!.id), "Dates unlocked")}><LockIcon />Unlock</button>
                ) : (
                  <button className="desk-btn" onClick={() => {
                    if (window.confirm(`Lock in ${windowLabel(selDate)}? Everyone will see it as the official dates.`))
                      run(supabase.from("trips").update({ locked_window_id: selDate.id }).eq("id", trip!.id), "Dates locked in");
                  }}><LockIcon />Lock in</button>
                )}
                <button className="desk-btn danger" onClick={() => {
                  if (window.confirm(`Remove ${windowLabel(selDate)}? Everyone's answers for these dates are deleted too.`)) {
                    run(supabase.from("date_windows").delete().eq("id", selDate.id), "Dates removed");
                    setSelected(null);
                  }
                }}><TrashIcon />Remove</button>
              </div>
            </div>
          )}

          <form
            className="desk-inline"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newName.trim()) { setError("Enter a name."); return; }
              run(supabase.from("golfers").insert({ trip_id: trip!.id, name: newName.trim() }), `${newName.trim()} added`);
              setNewName("");
            }}
          >
            <input className="desk-input" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Add golfer: first and last name" maxLength={40} aria-label="New golfer name" />
            <button className="desk-btn solid" type="submit">Add</button>
          </form>
          <form
            className="desk-inline"
            onSubmit={(e) => {
              e.preventDefault();
              if (!start || !end) { setError("Choose a start and end date."); return; }
              if (end < start) { setError("The end date is before the start date."); return; }
              run(supabase.from("date_windows").insert({ trip_id: trip!.id, start_date: start, end_date: end }), "Dates added");
              setStart(""); setEnd("");
            }}
          >
            <input className="desk-input" type="date" value={start} aria-label="New dates: start" onChange={(e) => { setStart(e.target.value); if (e.target.value) setEnd(addDays(e.target.value, 3)); }} />
            <input className="desk-input" type="date" value={end} aria-label="New dates: end" onChange={(e) => setEnd(e.target.value)} />
            <button className="desk-btn solid" type="submit">Add dates</button>
          </form>
        </section>

        {dupes.length > 0 && (
          <section id="dupes" hidden={tab !== "golfers"} className="desk-sec desk-dupes">
            <div className="desk-head">
              <h2>Possible duplicates</h2>
              <span className="desk-meta">{dupes.length === 1 ? "1 pair" : `${dupes.length} pairs`} with nearly the same name</span>
            </div>
            <ul className="desk-list">
              {dupes.map(([a, b]) => {
                const newer = new Date(a.created_at) > new Date(b.created_at) ? a.id : b.id;
                return (
                  <li key={pairKey(a, b)} className="desk-row">
                    {[a, b].map((g) => (
                      <div key={g.id} className="desk-dupe">
                        <span className="desk-name">{g.name}{g.id === newer && <em className="desk-pill new">Newer</em>}</span>
                        <span className="desk-time">
                          Joined {when(g.created_at)} · {STATUS_LABEL[g.status]}
                          {g.deposit_status === "confirmed" ? " · deposit received" : g.share_confirmed_at ? " · deposit sent" : ""}
                          {g.profiles ? " · has a profile" : ""}
                        </span>
                        <button className={g.id === newer ? "desk-btn danger solid-danger" : "desk-btn danger"} onClick={() => removeGolfer(g)}><TrashIcon />Remove</button>
                      </div>
                    ))}
                    <button className="desk-link" onClick={() => keepBoth(pairKey(a, b))}>Different people, keep both</button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {ready && (
        <section id="checklist" hidden={tab !== "golfers"} className="desk-sec">
          <div className="desk-head">
            <h2>Golfer checklist</h2>
            <span className="desk-meta">{allSet} of {checklist.length} all set</span>
          </div>
          <p className="desk-sub muted">Tick a step for anyone who's told you directly. In and Deposit update the Clubhouse for everyone. Deposit: pick Sent when it's on the way and Received once it lands. Only Received counts. The trash can removes a golfer.</p>
          <ul className="desk-list desk-check">
            {checklist.map((g) => {
              const yes = answerFor(g.id) === "yes";
              const filled = profileFilled(g);
              const prof = filled || !!g.profile_ok;
              return (
                <li key={g.id} className="desk-row">
                  <div className="desk-row-top">
                    <span className={yes && prof ? "road-check on" : "road-check"} aria-hidden="true">{yes && prof ? "✓" : ""}</span>
                    <span className="desk-name">{g.name}</span>
                    <button
                      className={yes ? "desk-tick on" : "desk-tick"}
                      aria-pressed={yes}
                      disabled={!lockedId}
                      onClick={() => run(supabase.rpc("admin_set_locked_answer", { p_golfer_id: g.id, p_answer: yes ? "maybe" : "yes" }), yes ? `${g.name}: back to maybe` : `${g.name} is in`)}
                    >In</button>
                    <select
                      className={`desk-tick desk-dep ${depositState(g)}`}
                      aria-label={`Deposit for ${g.name}`}
                      title={g.share_confirmed_at && g.share_via === "told_organizer" ? "They said they texted you" : g.share_confirmed_at && g.share_via === "app" ? "They marked it sent in the app" : undefined}
                      value={depositState(g)}
                      onChange={(e) => { const to = e.target.value as DepositState; run(setDeposit(g, to), `${g.name}: ${DEPOSIT_DONE[to]}`); }}
                    >
                      <option value="none">Deposit</option>
                      <option value="sent">Sent</option>
                      <option value="received">✓ Received</option>
                    </select>
                    <button
                      className={prof ? "desk-tick on" : "desk-tick"}
                      aria-pressed={prof}
                      disabled={filled}
                      title={filled ? "They filled in their profile" : undefined}
                      onClick={() => run(supabase.from("golfers").update({ profile_ok: !g.profile_ok }).eq("id", g.id), g.profile_ok ? `${g.name}: profile unchecked` : `${g.name}: profile checked off`)}
                    >Profile</button>
                    <button className="desk-icon sm danger" aria-label={`Remove ${g.name}`} title={`Remove ${g.name}`} onClick={() => removeGolfer(g)}><TrashIcon /></button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
        )}

        {ready && (
        <section id="arrivals" hidden={tab !== "golfers"} className="desk-sec">
          <div className="desk-head">
            <h2>Thursday arrivals</h2>
            <span className="desk-meta">{scrambleCount} in for the scramble (arriving by 5 PM)</span>
          </div>
          <ul className="desk-list">
            {byArrival.map((w) => (
              <li key={w.id} className="desk-row">
                <div className="desk-row-top">
                  <span className={w.scramble && w.people.length ? "road-check on" : "road-check"} aria-hidden="true">{w.scramble && w.people.length ? "✓" : ""}</span>
                  <span className="desk-name">{w.long}</span>
                  <span className="desk-tally"><b>{w.people.length}</b></span>
                </div>
                {w.people.length > 0 && <p className="desk-pass">{w.people.map((g) => g.name).join(", ")}</p>}
              </li>
            ))}
          </ul>
          {noArrival.length > 0 && <p className="desk-sub muted">No arrival time yet: {noArrival.map((g) => g.name).join(", ")}.</p>}
        </section>
        )}

        {ready && (
        <section id="captains" hidden={tab !== "cup"} className="desk-sec">
          <div className="desk-head">
            <h2>Team captains</h2>
            <span className="desk-meta">{captainsSet ? "Set by you" : "Three lowest handicaps"}</span>
          </div>
          <p className="desk-sub muted">Captains are the three lowest handicaps. You can manage and override the picks as needed, for example if someone doesn&apos;t want to be captain.</p>
          {(() => {
            // Handicaps: The Cup names captains only once everyone going has one. Add any that are missing here.
            const missing = goingList.filter((g) => hcpOf(g) === null);
            return (
              <div className="desk-hcp">
                <p className="desk-sub"><b>{goingList.length - missing.length} of {goingList.length}</b> handicaps in.{missing.length ? " The Cup shows captains once everyone has one." : " Captains now show on The Cup."}</p>
                {missing.length > 0 && (
                  <ul className="desk-list">
                    {missing.map((g) => (
                      <li key={g.id} className="desk-row">
                        <div className="desk-row-top">
                          <span className="road-check" aria-hidden="true" />
                          <span className="desk-name">{g.name}</span>
                          <Link className="desk-btn" href={`/profile?g=${g.id}`}>Add handicap</Link>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })()}
          {captains.length === 0 ? (
            <p className="desk-sub">Captains fill in here once golfers add a handicap to their profile.</p>
          ) : (
            <ul className="desk-list">
              {[0, 1, 2].map((slot) => {
                const g = captains[slot];
                return (
                  <li key={slot} className="desk-row">
                    <div className="desk-row-top">
                      <span className={g ? "road-check on" : "road-check"} aria-hidden="true">{slot + 1}</span>
                      <select className="desk-select desk-captain" aria-label={`Captain ${slot + 1}`} value={g?.id ?? ""}
                        onChange={(e) => e.target.value && swapCaptain(slot, e.target.value)}>
                        {!g && <option value="">Pick a captain</option>}
                        {pool.map((x) => (
                          <option key={x.id} value={x.id} disabled={x.id !== g?.id && captains.some((c) => c.id === x.id)}>{x.name} · {hcpLabel(x)}</option>
                        ))}
                      </select>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {captainsSet && (
            <button className="desk-link" onClick={() => run(supabase.from("trips").update({ captains: null }).eq("id", trip!.id), "Captains back to the three lowest handicaps")}>Go back to the three lowest handicaps</button>
          )}
        </section>
        )}

        {ready && (
        <section id="teams" hidden={tab !== "cup"} className="desk-sec">
          <div className="desk-head">
            <h2>Teams</h2>
            <span className="desk-meta">{(trip?.teams?.length ?? 0) ? `${goingList.filter((g) => g.team).length} of ${goingList.length} drafted` : "Name the teams after the draw"}</span>
          </div>
          <p className="desk-sub muted">After Thursday&apos;s draw, name the three teams and put each golfer on one. The Teams view on The Cup updates as you go.</p>
          <form
            className="desk-form"
            onSubmit={(e) => {
              e.preventDefault();
              const teams = teamNames.map((n, i) => ({ id: `t${i + 1}`, name: n.trim() || `Team ${i + 1}` }));
              run(supabase.from("trips").update({ teams }).eq("id", trip!.id), "Team names saved");
            }}
          >
            <div className="desk-form-row three">
              {teamNames.map((n, i) => (
                <label key={i}>Team {i + 1}<input className="desk-input" value={n} maxLength={30} onChange={(e) => setTeamNames(teamNames.map((x, j) => (j === i ? e.target.value : x)))} /></label>
              ))}
            </div>
            <button className="desk-btn solid" type="submit">{trip?.teams?.length ? "Update team names" : "Save team names"}</button>
          </form>
          {(trip?.teams?.length ?? 0) > 0 && (
            <ul className="desk-list">
              {[...goingList].sort((x, y) => (hcpOf(x) ?? 99) - (hcpOf(y) ?? 99)).map((g) => (
                <li key={g.id} className="desk-row">
                  <div className="desk-row-top">
                    <span className={g.team ? "road-check on" : "road-check"} aria-hidden="true">{g.team ? "✓" : ""}</span>
                    <span className="desk-name">{g.name}{captains.some((c) => c.id === g.id) && <em className="desk-pill new">Captain</em>}</span>
                    <select className="desk-select" aria-label={`Team for ${g.name}`} value={g.team ?? ""}
                      onChange={(e) => run(supabase.from("golfers").update({ team: e.target.value || null }).eq("id", g.id), e.target.value ? `${g.name} is on ${trip!.teams!.find((t) => t.id === e.target.value)?.name}` : `${g.name} taken off their team`)}>
                      <option value="">No team yet</option>
                      {trip!.teams!.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        )}

        {ready && (
        <section id="passes" hidden={tab !== "golfers"} className="desk-sec">
          <div className="desk-head">
            <h2>Gate guest passes</h2>
            <span className="desk-meta">{drivers.length ? `${withCar.length} of ${drivers.length} drivers added a car` : "Nobody driving yet"}</span>
          </div>
          <p className="desk-sub muted">Golfers who picked Driving on their profile, with their car, for a gate pass or parking. Only you see plates.</p>
          {drivers.length > 0 && (
            <>
              <ul className="desk-list">
                {drivers.map((g) => (
                  <li key={g.id} className="desk-row">
                    <div className="desk-row-top">
                      <span className={carLine(g) ? "road-check on" : "road-check"} aria-hidden="true">{carLine(g) ? "✓" : ""}</span>
                      <span className="desk-name">{g.name}</span>
                      <Link className="desk-btn" href={`/profile?g=${g.id}`}>{carLine(g) ? "Edit" : "Add car"}</Link>
                    </div>
                    <p className="desk-pass">{carLine(g) || "Car details to come"}{g.profiles?.arrival ? <span> · arriving {arrivalLabel(g.profiles.arrival)}</span> : null}</p>
                  </li>
                ))}
              </ul>
              <button className="desk-btn solid" onClick={() => copy(passText, "Guest pass list copied")}>Copy list for the gate</button>
            </>
          )}
        </section>
        )}

        <section id="feedback" hidden={tab !== "messages"} className="desk-sec">
          <div className="desk-head">
            <h2>Suggestions</h2>
            <span className="desk-meta">{unread} new · {notes.filter((n) => !n.archived).length} in the feed</span>
            {notes.some((n) => n.archived) && (
              <button className="desk-link" onClick={() => setShowArchived(!showArchived)}>{showArchived ? "Hide hidden" : "Hidden"}</button>
            )}
          </div>
          <ul className="desk-list">
            {visibleNotes.map((n) => (
              <li key={n.id} className={n.read_at ? "desk-row note" : "desk-row note unread"}>
                <div className="desk-row-top">
                  <span className="desk-name">{n.golfer_name}</span>
                  {!n.read_at && <span className="desk-pill new">New</span>}
                  {n.archived && <span className="desk-pill">Hidden</span>}
                  <span className="desk-pill votes">▲ {n.feedback_votes?.[0]?.count ?? 0}</span>
                  <span className="desk-time">{when(n.created_at)}</span>
                </div>
                <p className="desk-note">{n.message}</p>
                <div className="desk-actions">
                  {!n.read_at && (
                    <button className="desk-btn" onClick={() => run(supabase.from("feedback").update({ read_at: new Date().toISOString() }).eq("id", n.id), "Marked as read")}><CheckIcon />Read</button>
                  )}
                  {n.golfer_id && <button className="desk-btn" onClick={() => showHistory(n.golfer_id!)}><ClockIcon />History</button>}
                  <button
                    className="desk-btn"
                    onClick={() => run(supabase.from("feedback").update({ archived: !n.archived, read_at: n.read_at ?? new Date().toISOString() }).eq("id", n.id), n.archived ? "Back in the feed" : "Hidden from the feed")}
                  >
                    <ArchiveIcon />{n.archived ? "Show in feed" : "Hide from feed"}
                  </button>
                </div>
              </li>
            ))}
            {visibleNotes.length === 0 && <li className="desk-empty">{showArchived ? "No feedback yet." : "No suggestions yet. Posts from golfers show up here and in the feed in the Clubhouse."}</li>}
          </ul>
        </section>


        <section id="activity" hidden={tab !== "messages"} className="desk-sec">
          <div className="desk-head">
            <h2>Activity</h2>
            <select className="desk-select" value={who} onChange={(e) => { setWho(e.target.value); setActivityLimit(20); }} aria-label="Filter activity">
              <option value="all">Everyone</option>
              <option value="organizer">Your changes</option>
              {golfers.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>
          <ol className="desk-list desk-log">
            {visibleActivity.slice(0, activityLimit).map((e) => {
              const { title, lines } = describe(e);
              return (
                <li key={e.id} className={"desk-row log a-" + e.actor}>
                  <div className="desk-row-top">
                    <span className="desk-dot" aria-hidden="true" />
                    <span className="desk-log-title">{title}</span>
                    <span className="desk-time">{when(e.created_at)}</span>
                  </div>
                  {lines.map((l, i) => (
                    <div key={i} className={l.quote ? "desk-sub quote" : l.muted ? "desk-sub muted" : "desk-sub"}>{l.text}</div>
                  ))}
                </li>
              );
            })}
            {visibleActivity.length === 0 && <li className="desk-empty">No activity here yet.</li>}
          </ol>
          {visibleActivity.length > activityLimit && (
            <button className="desk-btn wide" onClick={() => setActivityLimit(activityLimit + 30)}>Show {Math.min(30, visibleActivity.length - activityLimit)} older</button>
          )}
        </section>

        <details className="desk-sec desk-settings" id="settings" hidden={tab !== "settings"}>
          <summary className="desk-head"><h2>Passcode</h2><span className="desk-meta">{settings.passcode ? "On" : "Off"}</span></summary>
          <form
            className="desk-form"
            onSubmit={(e) => {
              e.preventDefault();
              run(supabase.from("trips").update({ passcode: settings.passcode.trim() || null }).eq("id", trip!.id), settings.passcode.trim() ? "Passcode saved" : "Passcode turned off");
            }}
          >
            <p className="desk-sub muted">Optional. With a passcode, people need it to open the trip. Names, spots and dates are in <Link href="/setup">Trip setup</Link>.</p>
            <label>Passcode<input className="desk-input" value={settings.passcode} placeholder="None" onChange={(e) => setSettings({ ...settings, passcode: e.target.value })} maxLength={40} autoCapitalize="none" autoComplete="off" /></label>
            <button className="desk-btn solid" type="submit">Save passcode</button>
          </form>
        </details>
      </main>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
