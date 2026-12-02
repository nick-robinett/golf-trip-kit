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
await db.exec("reset role");
console.log("activity_log rows:", await count("select count(*) from public.activity_log"));
