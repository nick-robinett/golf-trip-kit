// Proves supabase/schema.sql + seed.sql rebuild a working database, without touching Supabase.
// Runs a throwaway Postgres in memory (PGlite), fakes the bits a fresh Supabase project already has
// (the anon/authenticated/service_role roles and auth.uid()), loads the files, then joins the trip as a guest.
//   npm i --no-save @electric-sql/pglite@0.2.17
//   node scripts/check-schema.mjs
// PGlite is Postgres 16, so the Postgres 17 "MAINTAIN" privilege is stripped for the test only.
import { PGlite } from "@electric-sql/pglite";
import { uuid_ossp } from "@electric-sql/pglite/contrib/uuid_ossp";

import fs from "node:fs";
const root = process.argv[2] ?? ".";
const db = new PGlite({ extensions: { uuid_ossp } });
// What a fresh Supabase project already has before you run anything.
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema extensions; create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema public, auth, extensions to anon, authenticated, service_role;
`);
const run = async (label, sql) => { try { await db.exec(sql); console.log("ok  ", label); } catch (e) { console.log("FAIL", label, "->", e.message); process.exit(1); } };
await run("schema.sql", fs.readFileSync(root + "/supabase/schema.sql", "utf8").replace(/^create extension if not exists pgcrypto.*$/m, "-- (pgcrypto: built into Supabase, not needed by these functions)").replaceAll("MAINTAIN, ", ""));
await run("seed.sql", fs.readFileSync(root + "/supabase/seed.sql", "utf8"));
const q = async (sql, p) => (await db.query(sql, p)).rows;
const count = async (sql) => Object.values((await q(sql))[0])[0];
console.log("tables", await count("select count(*) from pg_tables where schemaname='public'"),
  "functions", await count("select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where nspname='public'"),
  "policies", await count("select count(*) from pg_policies where schemaname='public'"),
  "triggers", await count("select count(*) from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where nspname='public' and not tgisinternal"),
  "indexes", await count("select count(*) from pg_indexes where schemaname='public'"));
// Smoke test as a guest (anon), the way the app calls it.
await db.exec("set role anon");
const board = (await q("select public.get_board('golf-trip', null) b"))[0].b;
console.log("get_board: trip =", board?.trip?.name ?? JSON.stringify(board).slice(0, 120), "| windows =", (board?.windows ?? board?.date_windows ?? []).length);
const w = board.windows?.[0]?.id;
const tok = (await q("select public.submit_response('golf-trip', null, 'Test Golfer', 'in', $1::jsonb, null) t", [JSON.stringify(w ? { [w]: "yes" } : {})]))[0].t;
console.log("submit_response: token", tok ? "issued" : "missing");
const me = (await q("select public.get_me('golf-trip', $1, null) m", [tok]))[0].m;
console.log("get_me:", me?.name ?? me?.golfer?.name ?? JSON.stringify(me).slice(0, 120));
await q("select public.submit_feedback('golf-trip', $1, 'Bring a putter', null)", [tok]);
console.log("submit_feedback: ok");
let blocked = false; try { await q("select * from public.golfers"); } catch { blocked = true; }
const rows = blocked ? "blocked" : (await q("select count(*) n from public.golfers"))[0].n + " rows visible";
console.log("guest reading golfers table directly:", rows);
console.log("get_settings (empty trip):", JSON.stringify((await q("select public.get_settings('golf-trip') s"))[0].s));
await db.exec("reset role");
// The setup wizard saves the trip's names and plan to trips.settings: guests read them back, the change is logged,
// and anything that isn't a JSON object is refused. (Saved as a signed-in organizer.)
const org = "00000000-0000-0000-0000-0000000000a1";
await q("insert into auth.users (id) values ($1)", [org]);
await q("insert into public.admins (user_id) values ($1)", [org]);
await q("select set_config('test.uid', $1, false)", [org]);
await q(`update public.trips set settings = '{"site":{"name":"Test Classic"}}' where slug = 'golf-trip'`);
const logged = (await q("select details from public.activity_log where action = 'organizer_changed_settings' order by id desc limit 1"))[0]?.details;
console.log("settings change logged:", JSON.stringify(logged));
let refused = false; try { await q("update public.trips set settings = '[]' where slug = 'golf-trip'"); } catch { refused = true; }
console.log("non-object settings:", refused ? "refused" : "ACCEPTED (bad)");
await q("select set_config('test.uid', '', false)");
await db.exec("set role anon");
const saved = (await q("select public.get_settings('golf-trip') s"))[0].s;
console.log("get_settings (saved):", saved?.site?.name ?? JSON.stringify(saved));
if (saved?.site?.name !== "Test Classic" || !refused || logged?.setup !== "updated") { console.log("FAIL settings"); process.exit(1); }
await db.exec("reset role");
// The setup wizard saves the way the app does: signed in (authenticated), through row security.
// The organizer can save settings, headcount and dates; a signed-in stranger and a guest change nothing.
const wizard = async (uid) => {
  await q("select set_config('test.uid', $1, false)", [uid]);
  await db.exec("set role authenticated");
  let n = 0;
  try {
    n = (await db.query(`update public.trips set settings = settings || '{"lodging":{"name":"Wizard Lodge"}}', max_golfers = 10 where slug = 'golf-trip' returning id`)).rows.length;
    await db.query("insert into public.date_windows (trip_id, start_date, end_date) select id, '2027-06-03', '2027-06-06' from public.trips where slug = 'golf-trip'");
  } catch { /* refused */ }
  await db.exec("reset role");
  return n;
};
const stranger = "00000000-0000-0000-0000-0000000000b2";
await q("insert into auth.users (id) values ($1)", [stranger]);
console.log("wizard save as organizer:", (await wizard(org)) === 1 ? "saved" : "FAILED");
console.log("wizard save as someone else:", (await wizard(stranger)) === 0 ? "nothing changed" : "CHANGED (bad)");
await q("select set_config('test.uid', '', false)");
const after = (await q("select settings->'lodging'->>'name' lodge, settings->'site'->>'name' site, max_golfers, (select count(*) from public.date_windows w where w.trip_id = t.id) windows from public.trips t where slug = 'golf-trip'"))[0];
console.log("after the wizard:", JSON.stringify(after));
let anonBlocked = false; try { await db.exec("set role anon"); await db.query("update public.trips set settings = '{}'"); } catch { anonBlocked = true; } finally { await db.exec("reset role"); }
console.log("guest editing the trip:", anonBlocked ? "blocked" : "ALLOWED (bad)");
if (after.lodge !== "Wizard Lodge" || after.site !== "Test Classic" || after.max_golfers !== 10 || Number(after.windows) !== 4 || !anonBlocked) { console.log("FAIL wizard"); process.exit(1); }
console.log("activity_log rows:", await count("select count(*) from public.activity_log"));
// After saving their name in setup, the organizer is put on the trip as a golfer (lib/organizer.ts):
// signed in, they join like /welcome does, then link that golfer to their login.
await q("select set_config('test.uid', $1, false)", [org]);
await db.exec("set role authenticated");
const orgTok = (await q("select public.submit_response('golf-trip', null, 'Arthur', 'in', '{}'::jsonb, null) t"))[0].t;
const orgMe = (await q("select public.get_me('golf-trip', $1, null) m", [orgTok]))[0].m;
await q("select public.set_admin_golfer($1)", [orgMe.id]);
const linkedId = (await q("select public.admin_me() g"))[0].g;
await db.exec("reset role");
await q("select set_config('test.uid', '', false)");
console.log("organizer joins and links:", linkedId === orgMe.id ? `linked as ${orgMe.name}` : "FAILED");
if (linkedId !== orgMe.id) process.exit(1);
