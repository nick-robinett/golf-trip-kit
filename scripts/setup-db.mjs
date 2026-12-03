// Sets up the database on the first deploy, so nobody has to paste SQL by hand.
// Runs before every build (npm run build). It only acts on a database that doesn't have the trip yet:
//   no tables      -> runs supabase/schema.sql, then supabase/seed.sql
//   tables, no trip -> runs supabase/seed.sql
//   trip is there  -> does nothing (your data is never touched)
// It uses POSTGRES_URL_NON_POOLING, which Vercel's Supabase integration adds to the project.
// Without it (a hand setup, or building on your computer) it skips quietly. It never stops the build:
// if anything goes wrong it says so in the build log, and the next deploy tries again.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SLUG = "golf-trip"; // must match TRIP_SLUG in lib/board.ts
const say = (msg) => console.log(`[database] ${msg}`);

// Connection details from the URL. Supabase needs SSL; its certificate isn't in Node's list,
// so the connection is encrypted without checking it. A local database (for testing) skips SSL.
export function connectionFrom(url) {
  const u = new URL(url);
  const local = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(u.hostname);
  return {
    host: u.hostname.replace(/^\[|\]$/g, ""),
    port: Number(u.port || 5432),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: decodeURIComponent(u.pathname.slice(1)) || "postgres",
    ssl: local || u.searchParams.get("sslmode") === "disable" ? false : { rejectUnauthorized: false },
    connectionTimeoutMillis: 15_000,
  };
}

// What's there already: "empty", "no-trip" or "ready".
export async function stateOf(client) {
  const { rows } = await client.query("select to_regclass('public.trips') is not null as has_tables");
  if (!rows[0].has_tables) return "empty";
  const trip = await client.query("select 1 from public.trips where slug = $1", [SLUG]);
  return trip.rowCount ? "ready" : "no-trip";
}

// Runs what's needed in one transaction, so a failure leaves the database as it was. The lock makes
// two builds running at once (say, a preview and production) take turns instead of both setting up.
export async function setUp(client, read = (f) => fs.readFileSync(path.join(root, "supabase", f), "utf8")) {
  if ((await stateOf(client)) === "ready") return "ready";
  await client.query("begin");
  try {
    await client.query("select pg_advisory_xact_lock(hashtext('golf-trip-kit setup'))");
    const state = await stateOf(client);
    if (state === "ready") { await client.query("commit"); return "ready"; }
    for (const f of state === "empty" ? ["schema.sql", "seed.sql"] : ["seed.sql"]) await client.query(read(f));
    await client.query("commit");
    return state === "empty" ? "created" : "seeded";
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  }
}

async function main() {
  const url = process.env.POSTGRES_URL_NON_POOLING;
  if (!url) {
    say("No POSTGRES_URL_NON_POOLING, so skipping database setup (fine for a hand setup or a local build).");
    return;
  }
  let pg;
  try { pg = (await import("pg")).default; } catch { say("The pg package isn't installed, so skipping database setup."); return; }
  let client;
  try {
    client = new pg.Client(connectionFrom(url));
    await client.connect();
    const done = await setUp(client);
    say({
      ready: "Already set up. Nothing changed.",
      created: "New database: created the tables and your trip.",
      seeded: "Tables were there; added your trip.",
    }[done]);
  } catch (e) {
    say(`Setup didn't finish: ${e.message}`);
    say("The site will still build. Redeploy to try again, or run supabase/schema.sql and seed.sql in Supabase's SQL Editor.");
  } finally {
    await client?.end().catch(() => {});
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
