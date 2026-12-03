-- The trip app's database: every table, rule and function, as it runs in production.
-- Built from the original trip app (schema "public" only; no guest data).
-- Needs Postgres 17 or later (the Supabase default).
-- To rebuild: run this whole file once in a NEW Supabase project (SQL Editor), then supabase/seed.sql.
-- With the one-click deploy, scripts/setup-db.mjs runs both files for you on the first build (see README).

set check_function_bodies = off;

-- ===== Extensions =====
create extension if not exists "uuid-ossp" with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ===== Sequences (for serial columns) =====

-- ===== Tables =====
create table public.activity_log (
  id bigint generated always as identity not null,
  trip_id uuid not null,
  golfer_id uuid,
  golfer_name text,
  actor text not null,
  action text not null,
  details jsonb default '{}'::jsonb not null,
  created_at timestamp with time zone default now() not null
);
create table public.admins (
  user_id uuid not null,
  created_at timestamp with time zone default now() not null,
  golfer_id uuid
);
create table public.answers (
  golfer_id uuid not null,
  window_id uuid not null,
  answer text not null
);
create table public.date_windows (
  id uuid default gen_random_uuid() not null,
  trip_id uuid not null,
  start_date date not null,
  end_date date not null,
  created_at timestamp with time zone default now() not null
);
create table public.feedback (
  id uuid default gen_random_uuid() not null,
  trip_id uuid not null,
  golfer_id uuid,
  golfer_name text not null,
  message text not null,
  created_at timestamp with time zone default now() not null,
  read_at timestamp with time zone,
  archived boolean default false not null
);
create table public.feedback_votes (
  feedback_id uuid not null,
  golfer_id uuid not null,
  created_at timestamp with time zone default now() not null
);
create table public.golfers (
  id uuid default gen_random_uuid() not null,
  trip_id uuid not null,
  name text not null,
  status text default 'invited'::text not null,
  token uuid default gen_random_uuid() not null,
  budget text,
  pace text,
  created_at timestamp with time zone default now() not null,
  responded_at timestamp with time zone,
  profile_id uuid,
  deposit_status text default 'none'::text not null,
  deposit_updated_at timestamp with time zone,
  profile_ok boolean default false not null,
  share_confirmed_at timestamp with time zone,
  share_via text,
  share_estimate text,
  team text
);
create table public.profiles (
  id uuid default gen_random_uuid() not null,
  ghin text,
  handicap_index numeric(3,1),
  handicap_source text default 'self'::text not null,
  phone text,
  shirt_size text,
  arrival text,
  travel text,
  updated_at timestamp with time zone default now() not null,
  golf jsonb default '{}'::jsonb not null,
  vehicle jsonb default '{}'::jsonb not null
);
create table public.round_players (
  round_id uuid not null,
  golfer_id uuid not null,
  tee text not null
);
create table public.rounds (
  id uuid default gen_random_uuid() not null,
  trip_id uuid not null,
  name text not null,
  course_id text not null,
  cup_round text,
  created_by uuid,
  created_at timestamp with time zone default now() not null
);
create table public.scores (
  round_id uuid not null,
  golfer_id uuid not null,
  hole integer not null,
  strokes integer not null,
  putts integer not null,
  fairway boolean,
  gir boolean,
  penalties integer,
  updated_by uuid,
  updated_at timestamp with time zone default now() not null
);
create table public.trips (
  id uuid default gen_random_uuid() not null,
  slug text not null,
  name text not null,
  tagline text default ''::text not null,
  max_golfers integer default 12 not null,
  locked_window_id uuid,
  created_at timestamp with time zone default now() not null,
  passcode text,
  house_booked_at timestamp with time zone,
  tees_booked_at timestamp with time zone,
  min_golfers integer default 8 not null,
  rsvp_deadline date,
  cost_lines jsonb default '[]'::jsonb not null,
  deposit_cents integer,
  deposit_due date,
  pay_note text,
  announcement text,
  announcement_at timestamp with time zone,
  house jsonb default '{}'::jsonb not null,
  captains uuid[],
  teams jsonb default '[]'::jsonb not null,
  settings jsonb default '{}'::jsonb not null
);

-- Serial sequences belong to their columns

-- ===== Keys and checks =====
alter table public.activity_log add constraint activity_log_pkey PRIMARY KEY (id);
alter table public.admins add constraint admins_pkey PRIMARY KEY (user_id);
alter table public.answers add constraint answers_pkey PRIMARY KEY (golfer_id, window_id);
alter table public.date_windows add constraint date_windows_pkey PRIMARY KEY (id);
alter table public.feedback add constraint feedback_pkey PRIMARY KEY (id);
alter table public.feedback_votes add constraint feedback_votes_pkey PRIMARY KEY (feedback_id, golfer_id);
alter table public.golfers add constraint golfers_pkey PRIMARY KEY (id);
alter table public.profiles add constraint profiles_pkey PRIMARY KEY (id);
alter table public.round_players add constraint round_players_pkey PRIMARY KEY (round_id, golfer_id);
alter table public.rounds add constraint rounds_pkey PRIMARY KEY (id);
alter table public.scores add constraint scores_pkey PRIMARY KEY (round_id, golfer_id, hole);
alter table public.trips add constraint trips_pkey PRIMARY KEY (id);
alter table public.golfers add constraint golfers_token_key UNIQUE (token);
alter table public.trips add constraint trips_slug_key UNIQUE (slug);
alter table public.activity_log add constraint activity_log_actor_check CHECK ((actor = ANY (ARRAY['golfer'::text, 'organizer'::text, 'system'::text])));
alter table public.answers add constraint answers_answer_check CHECK ((answer = ANY (ARRAY['yes'::text, 'maybe'::text, 'no'::text])));
alter table public.date_windows add constraint date_windows_check CHECK ((end_date >= start_date));
alter table public.feedback add constraint feedback_message_check CHECK (((char_length(btrim(message)) >= 1) AND (char_length(btrim(message)) <= 500)));
alter table public.golfers add constraint golfers_budget_check CHECK ((budget = ANY (ARRAY['value'::text, 'classic'::text, 'premium'::text])));
alter table public.golfers add constraint golfers_deposit_status_check CHECK ((deposit_status = ANY (ARRAY['none'::text, 'sent'::text, 'confirmed'::text])));
alter table public.golfers add constraint golfers_name_check CHECK (((char_length(btrim(name)) >= 1) AND (char_length(btrim(name)) <= 40)));
alter table public.golfers add constraint golfers_pace_check CHECK ((pace = ANY (ARRAY['18'::text, '27'::text, '36'::text])));
alter table public.golfers add constraint golfers_share_estimate_check CHECK (((share_estimate IS NULL) OR (char_length(share_estimate) <= 40)));
alter table public.golfers add constraint golfers_share_via_check CHECK (((share_via IS NULL) OR (share_via = ANY (ARRAY['app'::text, 'told_organizer'::text, 'organizer'::text]))));
alter table public.golfers add constraint golfers_status_check CHECK ((status = ANY (ARRAY['invited'::text, 'in'::text, 'maybe'::text, 'out'::text])));
alter table public.profiles add constraint profiles_arrival_check CHECK (((arrival IS NULL) OR (char_length(arrival) <= 60)));
alter table public.profiles add constraint profiles_ghin_check CHECK (((ghin IS NULL) OR (ghin ~ '^[0-9]{5,10}$'::text)));
alter table public.profiles add constraint profiles_handicap_index_check CHECK (((handicap_index IS NULL) OR ((handicap_index >= ('-10'::integer)::numeric) AND (handicap_index <= (54)::numeric))));
alter table public.profiles add constraint profiles_handicap_source_check CHECK ((handicap_source = ANY (ARRAY['self'::text, 'ghin'::text])));
alter table public.profiles add constraint profiles_phone_check CHECK (((phone IS NULL) OR ((char_length(phone) >= 7) AND (char_length(phone) <= 20))));
alter table public.profiles add constraint profiles_shirt_size_check CHECK (((shirt_size IS NULL) OR (shirt_size = ANY (ARRAY['S'::text, 'M'::text, 'L'::text, 'XL'::text, 'XXL'::text, 'XXXL'::text]))));
alter table public.profiles add constraint profiles_travel_check CHECK (((travel IS NULL) OR (travel = ANY (ARRAY['driving'::text, 'need_ride'::text, 'flying'::text]))));
alter table public.scores add constraint scores_check CHECK ((putts <= strokes));
alter table public.scores add constraint scores_hole_check CHECK (((hole >= 1) AND (hole <= 18)));
alter table public.scores add constraint scores_penalties_check CHECK (((penalties >= 0) AND (penalties <= 9)));
alter table public.scores add constraint scores_putts_check CHECK (((putts >= 0) AND (putts <= 10)));
alter table public.scores add constraint scores_strokes_check CHECK (((strokes >= 1) AND (strokes <= 15)));
alter table public.trips add constraint trips_announcement_check CHECK (((announcement IS NULL) OR (char_length(announcement) <= 400)));
alter table public.trips add constraint trips_deposit_cents_check CHECK (((deposit_cents IS NULL) OR ((deposit_cents >= 0) AND (deposit_cents <= 1000000))));
alter table public.trips add constraint trips_max_golfers_check CHECK (((max_golfers >= 1) AND (max_golfers <= 40)));
alter table public.trips add constraint trips_min_golfers_check CHECK (((min_golfers >= 1) AND (min_golfers <= 40)));
alter table public.trips add constraint trips_name_check CHECK (((char_length(btrim(name)) >= 1) AND (char_length(btrim(name)) <= 80)));
alter table public.trips add constraint trips_passcode_check CHECK (((passcode IS NULL) OR ((char_length(btrim(passcode)) >= 1) AND (char_length(btrim(passcode)) <= 40))));
alter table public.trips add constraint trips_settings_check CHECK (((jsonb_typeof(settings) = 'object'::text) AND (octet_length((settings)::text) <= 262144)));
alter table public.trips add constraint trips_pay_note_check CHECK (((pay_note IS NULL) OR (char_length(pay_note) <= 200)));

-- ===== Foreign keys =====
alter table public.activity_log add constraint activity_log_golfer_id_fkey FOREIGN KEY (golfer_id) REFERENCES public.golfers(id) ON DELETE SET NULL;
alter table public.activity_log add constraint activity_log_trip_id_fkey FOREIGN KEY (trip_id) REFERENCES public.trips(id) ON DELETE CASCADE;
alter table public.admins add constraint admins_golfer_id_fkey FOREIGN KEY (golfer_id) REFERENCES public.golfers(id) ON DELETE SET NULL;
alter table public.admins add constraint admins_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.answers add constraint answers_golfer_id_fkey FOREIGN KEY (golfer_id) REFERENCES public.golfers(id) ON DELETE CASCADE;
alter table public.answers add constraint answers_window_id_fkey FOREIGN KEY (window_id) REFERENCES public.date_windows(id) ON DELETE CASCADE;
alter table public.date_windows add constraint date_windows_trip_id_fkey FOREIGN KEY (trip_id) REFERENCES public.trips(id) ON DELETE CASCADE;
alter table public.feedback add constraint feedback_golfer_id_fkey FOREIGN KEY (golfer_id) REFERENCES public.golfers(id) ON DELETE SET NULL;
alter table public.feedback add constraint feedback_trip_id_fkey FOREIGN KEY (trip_id) REFERENCES public.trips(id) ON DELETE CASCADE;
alter table public.feedback_votes add constraint feedback_votes_feedback_id_fkey FOREIGN KEY (feedback_id) REFERENCES public.feedback(id) ON DELETE CASCADE;
alter table public.feedback_votes add constraint feedback_votes_golfer_id_fkey FOREIGN KEY (golfer_id) REFERENCES public.golfers(id) ON DELETE CASCADE;
alter table public.golfers add constraint golfers_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
alter table public.golfers add constraint golfers_trip_id_fkey FOREIGN KEY (trip_id) REFERENCES public.trips(id) ON DELETE CASCADE;
alter table public.round_players add constraint round_players_golfer_id_fkey FOREIGN KEY (golfer_id) REFERENCES public.golfers(id) ON DELETE CASCADE;
alter table public.round_players add constraint round_players_round_id_fkey FOREIGN KEY (round_id) REFERENCES public.rounds(id) ON DELETE CASCADE;
alter table public.rounds add constraint rounds_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.golfers(id) ON DELETE SET NULL;
alter table public.rounds add constraint rounds_trip_id_fkey FOREIGN KEY (trip_id) REFERENCES public.trips(id) ON DELETE CASCADE;
alter table public.scores add constraint scores_golfer_id_fkey FOREIGN KEY (golfer_id) REFERENCES public.golfers(id) ON DELETE CASCADE;
alter table public.scores add constraint scores_round_id_fkey FOREIGN KEY (round_id) REFERENCES public.rounds(id) ON DELETE CASCADE;
alter table public.scores add constraint scores_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.golfers(id) ON DELETE SET NULL;
alter table public.trips add constraint trips_locked_window_fk FOREIGN KEY (locked_window_id) REFERENCES public.date_windows(id) ON DELETE SET NULL;

-- ===== Functions =====
CREATE OR REPLACE FUNCTION public.admin_get_golfer(p_golfer_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when not (select public.is_admin()) then null else (
    select jsonb_build_object(
      'id', g.id, 'name', g.name, 'status', g.status, 'deposit', g.deposit_status, 'profile_ok', g.profile_ok,
      'answers', coalesce((select jsonb_object_agg(a.window_id, a.answer) from public.answers a where a.golfer_id = g.id), '{}'::jsonb),
      'profile', (select jsonb_build_object('ghin', p.ghin, 'handicap_index', p.handicap_index, 'handicap_source', p.handicap_source,
                                            'phone', p.phone, 'shirt_size', p.shirt_size, 'arrival', p.arrival, 'travel', p.travel,
                                            'golf', p.golf, 'vehicle', p.vehicle, 'updated_at', p.updated_at)
                  from public.profiles p where p.id = g.profile_id)
    ) from public.golfers g where g.id = p_golfer_id) end
$function$
;

CREATE OR REPLACE FUNCTION public.admin_me()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select golfer_id from public.admins where user_id = (select auth.uid()) $function$
;

CREATE OR REPLACE FUNCTION public.admin_save_profile(p_golfer_id uuid, p_profile jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_golfer public.golfers%rowtype;
begin
  if not (select public.is_admin()) then raise exception 'Organizer only.'; end if;
  select * into v_golfer from public.golfers where id = p_golfer_id;
  if not found then raise exception 'That golfer is gone.'; end if;
  perform public.apply_profile(v_golfer.id, p_profile);
  insert into public.activity_log (trip_id, golfer_id, golfer_name, actor, action, details)
    values (v_golfer.trip_id, v_golfer.id, v_golfer.name, 'organizer', 'organizer_updated_profile', '{}'::jsonb);
  return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_set_locked_answer(p_golfer_id uuid, p_answer text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_golfer public.golfers%rowtype;
  v_window uuid;
begin
  if not (select public.is_admin()) then raise exception 'Organizer only.'; end if;
  if p_answer not in ('yes','maybe','no') then raise exception 'Answer must be yes, maybe or no'; end if;
  select * into v_golfer from public.golfers where id = p_golfer_id;
  if not found then raise exception 'That golfer is gone.'; end if;
  select locked_window_id into v_window from public.trips where id = v_golfer.trip_id;
  if v_window is null then raise exception 'Lock a date first.'; end if;
  insert into public.answers (golfer_id, window_id, answer) values (v_golfer.id, v_window, p_answer)
    on conflict (golfer_id, window_id) do update set answer = excluded.answer;
  update public.golfers set status = case p_answer when 'yes' then 'in' when 'maybe' then 'maybe' else 'out' end where id = v_golfer.id;
  insert into public.activity_log (trip_id, golfer_id, golfer_name, actor, action, details)
    values (v_golfer.trip_id, v_golfer.id, v_golfer.name, 'organizer', 'organizer_set_answer', jsonb_build_object('answer', p_answer));
  return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_set_share(p_golfer_id uuid, p_confirmed boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_golfer public.golfers%rowtype;
begin
  if not (select public.is_admin()) then raise exception 'Organizer only.'; end if;
  select * into v_golfer from public.golfers where id = p_golfer_id;
  if not found then raise exception 'That golfer is gone.'; end if;
  update public.golfers set share_confirmed_at = case when p_confirmed then now() else null end,
    share_via = case when p_confirmed then 'organizer' else null end where id = v_golfer.id;
  insert into public.activity_log (trip_id, golfer_id, golfer_name, actor, action, details)
    values (v_golfer.trip_id, v_golfer.id, v_golfer.name, 'organizer', case when p_confirmed then 'organizer_confirmed_share' else 'organizer_unconfirmed_share' end, '{}'::jsonb);
  return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.answers_snapshot(p_golfer_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('start_date', w.start_date, 'end_date', w.end_date, 'answer', a.answer) order by w.start_date), '[]'::jsonb)
  from public.answers a join public.date_windows w on w.id = a.window_id
  where a.golfer_id = p_golfer_id
$function$
;

CREATE OR REPLACE FUNCTION public.apply_profile(p_golfer_id uuid, p_profile jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_pid uuid;
  v_ghin text := nullif(regexp_replace(coalesce(p_profile->>'ghin', ''), '\D', '', 'g'), '');
  v_hcp text := nullif(btrim(coalesce(p_profile->>'handicap_index', '')), '');
  v_score text := nullif(btrim(coalesce(p_profile->>'usual_score', '')), '');
begin
  if v_hcp is not null and v_hcp !~ '^\+?-?[0-9]{1,2}(\.[0-9])?$' then raise exception 'Handicap should look like 12.4'; end if;
  if v_hcp is not null and replace(v_hcp, '+', '-')::numeric > 20 then raise exception 'Handicaps top out at 20 for the trip. Enter 20.'; end if;
  if v_score is not null and (v_score !~ '^[0-9]{2,3}$' or v_score::int not between 55 and 160) then raise exception 'Usual score should be a number like 92'; end if;
  select profile_id into v_pid from public.golfers where id = p_golfer_id;
  if v_pid is null then
    insert into public.profiles default values returning id into v_pid;
    update public.golfers set profile_id = v_pid where id = p_golfer_id;
  end if;
  update public.profiles set
    ghin = v_ghin,
    handicap_index = case when v_hcp is null then null else replace(v_hcp, '+', '-')::numeric end,
    handicap_source = 'self',
    phone = nullif(btrim(coalesce(p_profile->>'phone', '')), ''),
    shirt_size = nullif(p_profile->>'shirt_size', ''),
    arrival = case when p_profile->>'arrival' in ('thu_4', 'thu_5', 'thu_6', 'thu_8') then p_profile->>'arrival' end,
    travel = nullif(p_profile->>'travel', ''),
    golf = jsonb_strip_nulls(jsonb_build_object(
      'usual_score', v_score::int,
      'strength', case when p_profile->>'strength' in ('driving', 'irons', 'short_game', 'putting') then p_profile->>'strength' end,
      'clubs', case when p_profile->>'clubs' in ('bringing', 'renting') then p_profile->>'clubs' end,
      'hand', case when p_profile->>'hand' in ('right', 'left') then p_profile->>'hand' end
    )),
    -- Vehicle for a gate pass or parking: only kept for golfers who are driving.
    vehicle = case when p_profile->>'travel' = 'driving' then jsonb_strip_nulls(jsonb_build_object(
      'car', nullif(left(btrim(coalesce(p_profile->>'car', '')), 40), ''),
      'color', nullif(left(btrim(coalesce(p_profile->>'car_color', '')), 20), ''),
      'plate', nullif(upper(left(btrim(coalesce(p_profile->>'plate', '')), 10)), ''),
      'plate_state', nullif(upper(left(btrim(coalesce(p_profile->>'plate_state', '')), 2)), '')
    )) else '{}'::jsonb end,
    updated_at = now()
  where id = v_pid;
end $function$
;

CREATE OR REPLACE FUNCTION public.claim_admin()
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then return false; end if;
  lock table public.admins in exclusive mode;
  if not exists (select 1 from public.admins) then
    insert into public.admins (user_id) values (v_uid);
  end if;
  return exists (select 1 from public.admins where user_id = v_uid);
end $function$
;

CREATE OR REPLACE FUNCTION public.claim_profile(p_slug text, p_name text, p_passcode text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_trip public.trips%rowtype;
  v_golfer public.golfers%rowtype;
begin
  select * into v_trip from public.trips where slug = p_slug;
  if not found then raise exception 'Trip not found'; end if;
  if not public.gate_open(v_trip.id, p_passcode) then raise exception 'Passcode required'; end if;
  select * into v_golfer from public.golfers
    where trip_id = v_trip.id and public.name_key(name) = public.name_key(p_name)
    limit 1;
  if not found then raise exception 'No one by that name is on the list yet.'; end if;
  insert into public.activity_log (trip_id, golfer_id, golfer_name, actor, action, details)
    values (v_trip.id, v_golfer.id, v_golfer.name, 'golfer', 'claimed_on_new_device', '{}'::jsonb);
  return v_golfer.token;
end $function$
;

CREATE OR REPLACE FUNCTION public.confirm_share(p_slug text, p_token uuid, p_passcode text, p_via text, p_estimate text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_trip public.trips%rowtype;
  v_golfer public.golfers%rowtype;
begin
  select * into v_trip from public.trips where slug = p_slug;
  if not found then raise exception 'Trip not found'; end if;
  if not public.gate_open(v_trip.id, p_passcode) then raise exception 'Passcode required'; end if;
  if p_via not in ('app','told_organizer') then raise exception 'Unknown confirmation'; end if;
  select * into v_golfer from public.golfers where token = p_token and trip_id = v_trip.id and status <> 'out';
  if not found then raise exception 'Join the trip first.'; end if;
  update public.golfers set share_confirmed_at = now(), share_via = p_via, share_estimate = left(p_estimate, 40) where id = v_golfer.id;
  insert into public.activity_log (trip_id, golfer_id, golfer_name, actor, action, details)
    values (v_trip.id, v_golfer.id, v_golfer.name, 'golfer', 'confirmed_share', jsonb_strip_nulls(jsonb_build_object('via', p_via, 'estimate', p_estimate)));
  return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.gate_open(p_trip_id uuid, p_passcode text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select t.passcode is null
      or lower(btrim(coalesce(p_passcode, ''))) = lower(btrim(t.passcode))
      or (select public.is_admin())
  from public.trips t where t.id = p_trip_id
$function$
;

CREATE OR REPLACE FUNCTION public.get_board(p_slug text, p_passcode text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when not public.gate_open(t.id, p_passcode) then jsonb_build_object('locked', true)
  else jsonb_build_object(
    'trip', jsonb_build_object('name', t.name, 'tagline', t.tagline, 'max_golfers', t.max_golfers, 'min_golfers', t.min_golfers,
                               'locked_window_id', t.locked_window_id, 'house_booked_at', t.house_booked_at, 'tees_booked_at', t.tees_booked_at,
                               'rsvp_deadline', t.rsvp_deadline, 'cost_lines', t.cost_lines, 'deposit_cents', t.deposit_cents,
                               'deposit_due', t.deposit_due, 'pay_note', t.pay_note, 'announcement', t.announcement,
                               'announcement_at', t.announcement_at, 'house', t.house),
    'windows', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'start_date', w.start_date, 'end_date', w.end_date) order by w.start_date)
                         from public.date_windows w where w.trip_id = t.id), '[]'::jsonb),
    'golfers', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'status', g.status, 'deposit', g.deposit_status,
                                                             'ready', public.golfer_ready(g.id), 'share', g.share_confirmed_at is not null) order by g.created_at)
                         from public.golfers g where g.trip_id = t.id), '[]'::jsonb),
    'answers', coalesce((select jsonb_agg(jsonb_build_object('golfer_id', a.golfer_id, 'window_id', a.window_id, 'answer', a.answer))
                         from public.answers a join public.golfers g on g.id = a.golfer_id
                         where g.trip_id = t.id and g.status in ('in','maybe')), '[]'::jsonb)
  ) end
  from public.trips t where t.slug = p_slug
$function$
;

CREATE OR REPLACE FUNCTION public.get_cup(p_slug text, p_passcode text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when not public.gate_open(t.id, p_passcode) then jsonb_build_object('locked', true)
  else jsonb_build_object(
    'teams', coalesce(t.teams, '[]'::jsonb),
    'captains', coalesce(to_jsonb(t.captains), '[]'::jsonb),
    'max_golfers', t.max_golfers,
    'golfers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id, 'name', g.name, 'status', g.status, 'team', g.team,
        'handicap_index', p.handicap_index, 'has_ghin', p.ghin is not null
      ) order by g.created_at)
      from public.golfers g left join public.profiles p on p.id = g.profile_id
      where g.trip_id = t.id and g.status in ('in', 'maybe')), '[]'::jsonb)
  ) end
  from public.trips t where t.slug = p_slug
$function$
;

CREATE OR REPLACE FUNCTION public.get_me(p_slug text, p_token uuid, p_passcode text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'id', g.id, 'name', g.name, 'status', g.status, 'deposit', g.deposit_status, 'profile_ok', g.profile_ok,
    'share_confirmed_at', g.share_confirmed_at, 'share_via', g.share_via,
    'answers', coalesce((select jsonb_object_agg(a.window_id, a.answer) from public.answers a where a.golfer_id = g.id), '{}'::jsonb),
    'profile', (select jsonb_build_object('ghin', p.ghin, 'handicap_index', p.handicap_index, 'handicap_source', p.handicap_source,
                                          'phone', p.phone, 'shirt_size', p.shirt_size, 'arrival', p.arrival, 'travel', p.travel,
                                          'golf', p.golf, 'vehicle', p.vehicle, 'updated_at', p.updated_at)
                from public.profiles p where p.id = g.profile_id)
  )
  from public.golfers g join public.trips t on t.id = g.trip_id
  where g.token = p_token and t.slug = p_slug and public.gate_open(t.id, p_passcode)
$function$
;

CREATE OR REPLACE FUNCTION public.get_public_profile(p_slug text, p_golfer_id uuid, p_passcode text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'id', g.id, 'name', g.name, 'status', g.status,
    'handicap_index', p.handicap_index, 'handicap_source', p.handicap_source, 'has_ghin', p.ghin is not null,
    'travel', p.travel, 'arrival', p.arrival, 'golf', coalesce(p.golf, '{}'::jsonb)
  )
  from public.golfers g join public.trips t on t.id = g.trip_id
  left join public.profiles p on p.id = g.profile_id
  where g.id = p_golfer_id and t.slug = p_slug and public.gate_open(t.id, p_passcode)
$function$
;

CREATE OR REPLACE FUNCTION public.get_round(p_slug text, p_passcode text, p_round_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when not public.gate_open(t.id, p_passcode) then jsonb_build_object('locked', true)
  else (select jsonb_build_object(
      'id', r.id, 'name', r.name, 'course_id', r.course_id, 'cup_round', r.cup_round,
      'players', coalesce((select jsonb_agg(jsonb_build_object('golfer_id', rp.golfer_id, 'name', g.name, 'tee', rp.tee,
                    'handicap_index', p.handicap_index, 'has_ghin', p.ghin is not null) order by g.name)
                  from public.round_players rp join public.golfers g on g.id = rp.golfer_id left join public.profiles p on p.id = g.profile_id
                  where rp.round_id = r.id), '[]'::jsonb),
      'scores', coalesce((select jsonb_agg(jsonb_build_object('golfer_id', s.golfer_id, 'hole', s.hole, 'strokes', s.strokes, 'putts', s.putts,
                    'fairway', s.fairway, 'gir', s.gir, 'penalties', s.penalties, 'updated_by', ub.name, 'updated_at', s.updated_at))
                  from public.scores s left join public.golfers ub on ub.id = s.updated_by where s.round_id = r.id), '[]'::jsonb)
    ) from public.rounds r where r.id = p_round_id and r.trip_id = t.id) end
  from public.trips t where t.slug = p_slug
$function$
;

CREATE OR REPLACE FUNCTION public.get_rounds(p_slug text, p_passcode text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when not public.gate_open(t.id, p_passcode) then jsonb_build_object('locked', true)
  else coalesce((select jsonb_agg(x.j order by x.active_at desc) from (
    select r.id,
      greatest(r.created_at, coalesce((select max(s.updated_at) from public.scores s where s.round_id = r.id), r.created_at)) as active_at,
      jsonb_build_object(
        'id', r.id, 'name', r.name, 'course_id', r.course_id, 'cup_round', r.cup_round, 'created_at', r.created_at,
        'active_at', greatest(r.created_at, coalesce((select max(s.updated_at) from public.scores s where s.round_id = r.id), r.created_at)),
        'players', coalesce((select jsonb_agg(jsonb_build_object('golfer_id', rp.golfer_id, 'name', g.name, 'tee', rp.tee,
                     'holes', (select count(*) from public.scores s where s.round_id = r.id and s.golfer_id = rp.golfer_id),
                     'strokes', (select coalesce(sum(s.strokes), 0) from public.scores s where s.round_id = r.id and s.golfer_id = rp.golfer_id),
                     'last_at', (select max(s.updated_at) from public.scores s where s.round_id = r.id and s.golfer_id = rp.golfer_id)
                   ) order by g.name) from public.round_players rp join public.golfers g on g.id = rp.golfer_id where rp.round_id = r.id), '[]'::jsonb)
      ) as j
    from public.rounds r where r.trip_id = t.id) x), '[]'::jsonb) end
  from public.trips t where t.slug = p_slug
$function$
;

CREATE OR REPLACE FUNCTION public.get_settings(p_slug text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  -- The trip's setup from the wizard: names, schedule, courses, map pins, lodging example.
  -- Public on purpose (it is what every page is built from, like the site title); never guest data.
  select t.settings from public.trips t where t.slug = p_slug
$function$
;

CREATE OR REPLACE FUNCTION public.get_suggestions(p_slug text, p_token uuid, p_passcode text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with me as (
    select g.id from public.golfers g join public.trips t on t.id = g.trip_id where g.token = p_token and t.slug = p_slug
  )
  select case when not public.gate_open(t.id, p_passcode) then jsonb_build_object('locked', true) else jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(item order by (item->>'votes')::int desc, item->>'created_at' desc)
      from (
        select jsonb_build_object(
          'id', f.id,
          'author', split_part(btrim(f.golfer_name), ' ', 1)
                    || case when position(' ' in btrim(f.golfer_name)) > 0
                            then ' ' || upper(left(split_part(btrim(f.golfer_name), ' ', 2), 1)) || '.' else '' end,
          'message', f.message,
          'created_at', f.created_at,
          'votes', (select count(*) from public.feedback_votes v where v.feedback_id = f.id),
          'voted', exists (select 1 from public.feedback_votes v where v.feedback_id = f.id and v.golfer_id = (select id from me)),
          'own', f.golfer_id is not null and f.golfer_id = (select id from me)
        ) as item
        from public.feedback f where f.trip_id = t.id and not f.archived
      ) x
    ), '[]'::jsonb)
  ) end
  from public.trips t where t.slug = p_slug
$function$
;

CREATE OR REPLACE FUNCTION public.golfer_ready(p_golfer_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.golfers g join public.trips t on t.id = g.trip_id
    join public.answers a on a.golfer_id = g.id and a.window_id = t.locked_window_id and a.answer = 'yes'
    left join public.profiles p on p.id = g.profile_id
    where g.id = p_golfer_id and g.status <> 'out'
      and (g.profile_ok or (p.handicap_index is not null and p.phone is not null and p.travel is not null))
  )
$function$
;

CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select exists (select 1 from public.admins where user_id = (select auth.uid())) $function$
;

CREATE OR REPLACE FUNCTION public.log_organizer_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_trip uuid;
  v_golfer uuid;
  v_name text;
  v_action text;
  v_details jsonb := '{}'::jsonb;
begin
  if not (select public.is_admin()) then return coalesce(new, old); end if;

  if tg_table_name = 'golfers' then
    v_trip := coalesce(new.trip_id, old.trip_id);
    if tg_op = 'INSERT' then
      v_golfer := new.id; v_name := new.name; v_action := 'organizer_added_golfer';
    elsif tg_op = 'DELETE' then
      v_golfer := null; v_name := old.name; v_action := 'organizer_removed_golfer';
      v_details := jsonb_build_object('status', old.status, 'answers', public.answers_snapshot(old.id));
    elsif new.deposit_status is distinct from old.deposit_status then
      v_golfer := new.id; v_name := new.name; v_action := 'organizer_changed_deposit';
      v_details := jsonb_build_object('from', old.deposit_status, 'to', new.deposit_status);
    else
      if new.status is not distinct from old.status and new.name is not distinct from old.name then return new; end if;
      v_golfer := new.id; v_name := new.name; v_action := 'organizer_changed_golfer';
      v_details := jsonb_build_object('from_status', old.status, 'to_status', new.status)
        || case when new.name <> old.name then jsonb_build_object('previous_name', old.name) else '{}'::jsonb end;
    end if;
  elsif tg_table_name = 'date_windows' then
    v_trip := coalesce(new.trip_id, old.trip_id);
    v_action := case tg_op when 'INSERT' then 'organizer_added_dates' when 'DELETE' then 'organizer_removed_dates' else 'organizer_changed_dates' end;
    v_details := jsonb_build_object('start_date', coalesce(new.start_date, old.start_date), 'end_date', coalesce(new.end_date, old.end_date));
  elsif tg_table_name = 'trips' then
    v_trip := new.id;
    if new.locked_window_id is distinct from old.locked_window_id then
      v_action := case when new.locked_window_id is null then 'organizer_unlocked_dates' else 'organizer_locked_dates' end;
      v_details := coalesce((select jsonb_build_object('start_date', w.start_date, 'end_date', w.end_date)
                             from public.date_windows w where w.id = coalesce(new.locked_window_id, old.locked_window_id)), '{}'::jsonb);
    elsif new.announcement is distinct from old.announcement then
      v_action := case when new.announcement is null then 'organizer_cleared_announcement' else 'organizer_posted_announcement' end;
      v_details := jsonb_strip_nulls(jsonb_build_object('message', new.announcement));
    else
      v_action := 'organizer_changed_settings';
      v_details := jsonb_strip_nulls(jsonb_build_object(
        'name', case when new.name <> old.name then new.name end,
        'tagline', case when new.tagline <> old.tagline then new.tagline end,
        'max_golfers', case when new.max_golfers <> old.max_golfers then new.max_golfers end,
        'min_golfers', case when new.min_golfers <> old.min_golfers then new.min_golfers end,
        'rsvp_deadline', case when new.rsvp_deadline is distinct from old.rsvp_deadline then coalesce(new.rsvp_deadline::text, 'cleared') end,
        'costs', case when new.cost_lines is distinct from old.cost_lines or new.deposit_cents is distinct from old.deposit_cents
                       or new.deposit_due is distinct from old.deposit_due or new.pay_note is distinct from old.pay_note then 'updated' end,
        'house', case when new.house is distinct from old.house then 'updated' end,
        'setup', case when new.settings is distinct from old.settings then 'updated' end,
        'passcode', case when new.passcode is distinct from old.passcode then case when new.passcode is null then 'turned off' else 'changed' end end));
      if v_details = '{}'::jsonb then return new; end if;
    end if;
  end if;

  insert into public.activity_log (trip_id, golfer_id, golfer_name, actor, action, details)
  values (v_trip, v_golfer, v_name, 'organizer', v_action, v_details);
  return coalesce(new, old);
end $function$
;

CREATE OR REPLACE FUNCTION public.mark_deposit_sent(p_slug text, p_token uuid, p_passcode text, p_sent boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_trip public.trips%rowtype;
  v_golfer public.golfers%rowtype;
begin
  select * into v_trip from public.trips where slug = p_slug;
  if not found then raise exception 'Trip not found'; end if;
  if not public.gate_open(v_trip.id, p_passcode) then raise exception 'Passcode required'; end if;
  select * into v_golfer from public.golfers where token = p_token and trip_id = v_trip.id and status in ('in','maybe');
  if not found then raise exception 'Join the trip first.'; end if;
  if v_golfer.deposit_status = 'confirmed' then return 'confirmed'; end if;
  update public.golfers set deposit_status = case when p_sent then 'sent' else 'none' end, deposit_updated_at = now() where id = v_golfer.id;
  insert into public.activity_log (trip_id, golfer_id, golfer_name, actor, action, details)
    values (v_trip.id, v_golfer.id, v_golfer.name, 'golfer', case when p_sent then 'sent_deposit' else 'unsent_deposit' end, '{}'::jsonb);
  return case when p_sent then 'sent' else 'none' end;
end $function$
;

CREATE OR REPLACE FUNCTION public.name_key(p_name text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$ select lower(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g')) $function$
;

CREATE OR REPLACE FUNCTION public.name_taken(p_slug text, p_name text, p_token uuid, p_passcode text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.golfers g join public.trips t on t.id = g.trip_id
    where t.slug = p_slug
      and public.gate_open(t.id, p_passcode)
      and public.name_key(g.name) = public.name_key(p_name)
      and (p_token is null or g.token <> p_token)
  )
$function$
;

CREATE OR REPLACE FUNCTION public.save_profile(p_slug text, p_token uuid, p_passcode text, p_profile jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_trip public.trips%rowtype;
  v_golfer public.golfers%rowtype;
begin
  select * into v_trip from public.trips where slug = p_slug;
  if not found then raise exception 'Trip not found'; end if;
  if not public.gate_open(v_trip.id, p_passcode) then raise exception 'Passcode required'; end if;
  select * into v_golfer from public.golfers where token = p_token and trip_id = v_trip.id;
  if not found then raise exception 'Join the trip first.'; end if;
  perform public.apply_profile(v_golfer.id, p_profile);
  insert into public.activity_log (trip_id, golfer_id, golfer_name, actor, action, details)
    values (v_trip.id, v_golfer.id, v_golfer.name, 'golfer', 'updated_profile', '{}'::jsonb);
  return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.save_score(p_slug text, p_token uuid, p_passcode text, p_round_id uuid, p_golfer_id uuid, p_hole integer, p_strokes integer, p_putts integer, p_fairway boolean DEFAULT NULL::boolean, p_gir boolean DEFAULT NULL::boolean, p_penalties integer DEFAULT NULL::integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_trip public.trips%rowtype; v_me public.golfers%rowtype; v_player text; v_old public.scores%rowtype;
begin
  select * into v_trip from public.trips where slug = p_slug;
  if not found or not public.gate_open(v_trip.id, p_passcode) then raise exception 'Trip not found'; end if;
  select * into v_me from public.golfers where id = public.scoring_actor(v_trip.id, p_token);
  if not found then raise exception 'Join the trip first.'; end if;
  select g.name into v_player from public.round_players rp join public.rounds r on r.id = rp.round_id join public.golfers g on g.id = rp.golfer_id
    where rp.round_id = p_round_id and rp.golfer_id = p_golfer_id and r.trip_id = v_trip.id;
  if v_player is null then raise exception 'That golfer isn''t in this round.'; end if;
  if p_strokes is null or p_putts is null then raise exception 'Strokes and putts are both needed.'; end if;
  if p_putts > p_strokes then raise exception 'Putts can''t be more than strokes.'; end if;
  select * into v_old from public.scores where round_id = p_round_id and golfer_id = p_golfer_id and hole = p_hole;
  insert into public.scores (round_id, golfer_id, hole, strokes, putts, fairway, gir, penalties, updated_by, updated_at)
    values (p_round_id, p_golfer_id, p_hole, p_strokes, p_putts, p_fairway, p_gir, p_penalties, v_me.id, now())
    on conflict (round_id, golfer_id, hole) do update set strokes = excluded.strokes, putts = excluded.putts, fairway = excluded.fairway,
      gir = excluded.gir, penalties = excluded.penalties, updated_by = excluded.updated_by, updated_at = now();
  insert into public.activity_log (trip_id, golfer_id, golfer_name, actor, action, details)
    values (v_trip.id, v_me.id, v_me.name, 'golfer', 'entered_score', jsonb_build_object(
      'round_id', p_round_id, 'player', v_player, 'player_id', p_golfer_id, 'hole', p_hole, 'strokes', p_strokes, 'putts', p_putts,
      'was', case when v_old.round_id is null then null else jsonb_build_object('strokes', v_old.strokes, 'putts', v_old.putts) end));
  return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.scoring_actor(p_trip_id uuid, p_token uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(
    (select g.id from public.golfers g where p_token is not null and g.token = p_token and g.trip_id = p_trip_id),
    (select g.id from public.admins a join public.golfers g on g.id = a.golfer_id where a.user_id = (select auth.uid()) and g.trip_id = p_trip_id)
  )
$function$
;

CREATE OR REPLACE FUNCTION public.set_admin_golfer(p_golfer_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not (select public.is_admin()) then raise exception 'Organizer only.'; end if;
  update public.admins set golfer_id = p_golfer_id where user_id = (select auth.uid());
  return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.set_round_tee(p_slug text, p_token uuid, p_passcode text, p_round_id uuid, p_golfer_id uuid, p_tee text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_trip public.trips%rowtype;
begin
  select * into v_trip from public.trips where slug = p_slug;
  if not found or not public.gate_open(v_trip.id, p_passcode) then raise exception 'Trip not found'; end if;
  if public.scoring_actor(v_trip.id, p_token) is null then raise exception 'Join the trip first.'; end if;
  update public.round_players rp set tee = left(p_tee, 20)
    from public.rounds r where r.id = rp.round_id and r.trip_id = v_trip.id and rp.round_id = p_round_id and rp.golfer_id = p_golfer_id;
  return found;
end $function$
;

CREATE OR REPLACE FUNCTION public.start_round(p_slug text, p_token uuid, p_passcode text, p_name text, p_course_id text, p_players jsonb, p_cup_round text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_trip public.trips%rowtype; v_me public.golfers%rowtype; v_round uuid; v_p jsonb;
begin
  select * into v_trip from public.trips where slug = p_slug;
  if not found or not public.gate_open(v_trip.id, p_passcode) then raise exception 'Trip not found'; end if;
  select * into v_me from public.golfers where id = public.scoring_actor(v_trip.id, p_token);
  if not found then raise exception 'Join the trip first.'; end if;
  if coalesce(btrim(p_course_id), '') = '' then raise exception 'Pick a course.'; end if;
  if jsonb_array_length(coalesce(p_players, '[]'::jsonb)) = 0 then raise exception 'Add at least one golfer.'; end if;
  insert into public.rounds (trip_id, name, course_id, cup_round, created_by)
    values (v_trip.id, left(coalesce(nullif(btrim(p_name), ''), 'Round'), 60), p_course_id, nullif(p_cup_round, ''), v_me.id)
    returning id into v_round;
  for v_p in select * from jsonb_array_elements(p_players) loop
    insert into public.round_players (round_id, golfer_id, tee)
      select v_round, g.id, left(coalesce(nullif(v_p->>'tee', ''), 'White'), 20)
      from public.golfers g where g.id = (v_p->>'golfer_id')::uuid and g.trip_id = v_trip.id
      on conflict do nothing;
  end loop;
  insert into public.activity_log (trip_id, golfer_id, golfer_name, actor, action, details)
    values (v_trip.id, v_me.id, v_me.name, 'golfer', 'started_round', jsonb_build_object('round', p_name, 'course', p_course_id));
  return v_round;
end $function$
;

CREATE OR REPLACE FUNCTION public.submit_feedback(p_slug text, p_token uuid, p_message text, p_passcode text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_trip public.trips%rowtype;
  v_golfer public.golfers%rowtype;
  v_message text := btrim(coalesce(p_message, ''));
begin
  select * into v_trip from public.trips where slug = p_slug;
  if not found then raise exception 'Trip not found'; end if;
  if not public.gate_open(v_trip.id, p_passcode) then raise exception 'Passcode required'; end if;
  select * into v_golfer from public.golfers where token = p_token and trip_id = v_trip.id and status in ('in','maybe');
  if not found then raise exception 'Only golfers on the trip can send feedback.'; end if;
  if char_length(v_message) not between 1 and 500 then raise exception 'Write a note of up to 500 characters.'; end if;
  if (select count(*) from public.feedback where golfer_id = v_golfer.id and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'That''s a lot of notes. Try again in a little while.';
  end if;
  insert into public.feedback (trip_id, golfer_id, golfer_name, message) values (v_trip.id, v_golfer.id, v_golfer.name, v_message);
  insert into public.activity_log (trip_id, golfer_id, golfer_name, actor, action, details)
    values (v_trip.id, v_golfer.id, v_golfer.name, 'golfer', 'sent_feedback', jsonb_build_object('message', v_message));
  return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.submit_response(p_slug text, p_token uuid, p_name text, p_status text, p_answers jsonb, p_passcode text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_trip public.trips%rowtype;
  v_golfer public.golfers%rowtype;
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_count int;
  v_new boolean := p_token is null;
  v_before jsonb := '[]'::jsonb;
  v_old_name text;
  v_old_status text;
begin
  select * into v_trip from public.trips where slug = p_slug for update;
  if not found then raise exception 'Trip not found'; end if;
  if not public.gate_open(v_trip.id, p_passcode) then raise exception 'Passcode required'; end if;
  if char_length(v_name) not between 1 and 40 then raise exception 'Enter your name'; end if;
  if p_status is null or p_status not in ('in','maybe','out') then raise exception 'Choose in, maybe or out'; end if;

  if exists (select 1 from public.golfers
             where trip_id = v_trip.id and public.name_key(name) = public.name_key(v_name)
               and (p_token is null or token <> p_token)) then
    raise exception '% is already on the list. If that''s you, ask the organizer for your personal invite link.', v_name;
  end if;

  if not v_new then
    select * into v_golfer from public.golfers where token = p_token and trip_id = v_trip.id;
    if not found then raise exception 'Invite not recognised'; end if;
    v_before := public.answers_snapshot(v_golfer.id);
    v_old_name := v_golfer.name;
    v_old_status := v_golfer.status;
    update public.golfers set name = v_name, status = p_status, responded_at = now() where id = v_golfer.id;
  else
    select count(*) into v_count from public.golfers where trip_id = v_trip.id and status <> 'out';
    if v_count >= v_trip.max_golfers then raise exception 'This trip is full'; end if;
    insert into public.golfers (trip_id, name, status, responded_at)
      values (v_trip.id, v_name, p_status, now())
      returning * into v_golfer;
  end if;

  delete from public.answers where golfer_id = v_golfer.id;
  if p_status <> 'out' then
    insert into public.answers (golfer_id, window_id, answer)
    select v_golfer.id, w.id, e.value
    from jsonb_each_text(coalesce(p_answers, '{}'::jsonb)) e
    join public.date_windows w on w.id::text = e.key and w.trip_id = v_trip.id
    where e.value in ('yes','maybe','no');
  end if;

  insert into public.activity_log (trip_id, golfer_id, golfer_name, actor, action, details)
  values (v_trip.id, v_golfer.id, v_name, 'golfer',
    case when v_new then 'joined' when v_old_status = 'invited' then 'answered_invite' else 'updated_answers' end,
    jsonb_build_object('status', p_status, 'answers', public.answers_snapshot(v_golfer.id))
      || case when v_new then '{}'::jsonb else jsonb_build_object('previous_answers', v_before) end
      || case when v_old_name is not null and v_old_name <> v_name then jsonb_build_object('previous_name', v_old_name) else '{}'::jsonb end);

  return v_golfer.token;
end $function$
;

CREATE OR REPLACE FUNCTION public.toggle_suggestion_vote(p_slug text, p_token uuid, p_feedback_id uuid, p_passcode text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_trip public.trips%rowtype;
  v_golfer public.golfers%rowtype;
  v_post public.feedback%rowtype;
begin
  select * into v_trip from public.trips where slug = p_slug;
  if not found then raise exception 'Trip not found'; end if;
  if not public.gate_open(v_trip.id, p_passcode) then raise exception 'Passcode required'; end if;
  select * into v_golfer from public.golfers where token = p_token and trip_id = v_trip.id and status in ('in','maybe');
  if not found then raise exception 'Join the trip to upvote.'; end if;
  select * into v_post from public.feedback where id = p_feedback_id and trip_id = v_trip.id and not archived;
  if not found then raise exception 'That suggestion is gone.'; end if;
  if v_post.golfer_id = v_golfer.id then raise exception 'You can''t upvote your own suggestion.'; end if;

  if exists (select 1 from public.feedback_votes where feedback_id = v_post.id and golfer_id = v_golfer.id) then
    delete from public.feedback_votes where feedback_id = v_post.id and golfer_id = v_golfer.id;
    insert into public.activity_log (trip_id, golfer_id, golfer_name, actor, action, details)
      values (v_trip.id, v_golfer.id, v_golfer.name, 'golfer', 'removed_upvote', jsonb_build_object('message', v_post.message, 'author', v_post.golfer_name));
    return false;
  end if;
  insert into public.feedback_votes (feedback_id, golfer_id) values (v_post.id, v_golfer.id);
  insert into public.activity_log (trip_id, golfer_id, golfer_name, actor, action, details)
    values (v_trip.id, v_golfer.id, v_golfer.name, 'golfer', 'upvoted', jsonb_build_object('message', v_post.message, 'author', v_post.golfer_name));
  return true;
end $function$
;

-- ===== Indexes =====
CREATE INDEX activity_golfer_idx ON public.activity_log USING btree (golfer_id);
CREATE INDEX activity_trip_idx ON public.activity_log USING btree (trip_id, created_at DESC);
CREATE INDEX answers_window_idx ON public.answers USING btree (window_id);
CREATE INDEX date_windows_trip_idx ON public.date_windows USING btree (trip_id);
CREATE INDEX feedback_golfer_idx ON public.feedback USING btree (golfer_id);
CREATE INDEX feedback_trip_idx ON public.feedback USING btree (trip_id, created_at DESC);
CREATE INDEX feedback_votes_golfer_idx ON public.feedback_votes USING btree (golfer_id);
CREATE INDEX golfers_profile_idx ON public.golfers USING btree (profile_id);
CREATE INDEX golfers_trip_idx ON public.golfers USING btree (trip_id);
CREATE UNIQUE INDEX golfers_trip_name_unique ON public.golfers USING btree (trip_id, public.name_key(name));
CREATE INDEX trips_locked_window_idx ON public.trips USING btree (locked_window_id);

-- ===== Triggers =====
CREATE TRIGGER log_date_changes AFTER INSERT OR DELETE OR UPDATE ON public.date_windows FOR EACH ROW EXECUTE FUNCTION public.log_organizer_change();
CREATE TRIGGER log_golfer_changes AFTER INSERT OR UPDATE ON public.golfers FOR EACH ROW EXECUTE FUNCTION public.log_organizer_change();
CREATE TRIGGER log_golfer_removals BEFORE DELETE ON public.golfers FOR EACH ROW EXECUTE FUNCTION public.log_organizer_change();
CREATE TRIGGER log_trip_changes AFTER UPDATE ON public.trips FOR EACH ROW EXECUTE FUNCTION public.log_organizer_change();

-- ===== Row level security =====
alter table public.activity_log enable row level security;
alter table public.admins enable row level security;
alter table public.answers enable row level security;
alter table public.date_windows enable row level security;
alter table public.feedback enable row level security;
alter table public.feedback_votes enable row level security;
alter table public.golfers enable row level security;
alter table public.profiles enable row level security;
alter table public.round_players enable row level security;
alter table public.rounds enable row level security;
alter table public.scores enable row level security;
alter table public.trips enable row level security;
create policy "admins read activity" on public.activity_log as permissive for select to authenticated using (( SELECT public.is_admin() AS is_admin));
create policy "admins see own row" on public.admins as permissive for select to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "admins manage answers" on public.answers as permissive for all to authenticated using (( SELECT public.is_admin() AS is_admin)) with check (( SELECT public.is_admin() AS is_admin));
create policy "admins manage date windows" on public.date_windows as permissive for all to authenticated using (( SELECT public.is_admin() AS is_admin)) with check (( SELECT public.is_admin() AS is_admin));
create policy "admins manage feedback" on public.feedback as permissive for all to authenticated using (( SELECT public.is_admin() AS is_admin)) with check (( SELECT public.is_admin() AS is_admin));
create policy "admins read feedback votes" on public.feedback_votes as permissive for select to authenticated using (( SELECT public.is_admin() AS is_admin));
create policy "admins manage golfers" on public.golfers as permissive for all to authenticated using (( SELECT public.is_admin() AS is_admin)) with check (( SELECT public.is_admin() AS is_admin));
create policy "admins read profiles" on public.profiles as permissive for select to authenticated using (( SELECT public.is_admin() AS is_admin));
create policy "admins manage round players" on public.round_players as permissive for all to authenticated using (( SELECT public.is_admin() AS is_admin)) with check (( SELECT public.is_admin() AS is_admin));
create policy "admins manage rounds" on public.rounds as permissive for all to authenticated using (( SELECT public.is_admin() AS is_admin)) with check (( SELECT public.is_admin() AS is_admin));
create policy "admins manage scores" on public.scores as permissive for all to authenticated using (( SELECT public.is_admin() AS is_admin)) with check (( SELECT public.is_admin() AS is_admin));
create policy "admins manage trips" on public.trips as permissive for all to authenticated using (( SELECT public.is_admin() AS is_admin)) with check (( SELECT public.is_admin() AS is_admin));

-- ===== Who can do what =====
revoke all on table public.activity_log from public, anon, authenticated, service_role;
grant SELECT on table public.activity_log to authenticated;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.activity_log to service_role;
revoke all on sequence public.activity_log_id_seq from public, anon, authenticated, service_role;
grant SELECT, UPDATE, USAGE on sequence public.activity_log_id_seq to anon;
grant SELECT, UPDATE, USAGE on sequence public.activity_log_id_seq to authenticated;
grant SELECT, UPDATE, USAGE on sequence public.activity_log_id_seq to service_role;
revoke all on table public.admins from public, anon, authenticated, service_role;
grant SELECT on table public.admins to authenticated;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.admins to service_role;
revoke all on table public.answers from public, anon, authenticated, service_role;
grant DELETE, INSERT, SELECT, UPDATE on table public.answers to authenticated;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.answers to service_role;
revoke all on table public.date_windows from public, anon, authenticated, service_role;
grant DELETE, INSERT, SELECT, UPDATE on table public.date_windows to authenticated;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.date_windows to service_role;
revoke all on table public.feedback from public, anon, authenticated, service_role;
grant DELETE, SELECT, UPDATE on table public.feedback to authenticated;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.feedback to service_role;
revoke all on table public.feedback_votes from public, anon, authenticated, service_role;
grant SELECT on table public.feedback_votes to authenticated;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.feedback_votes to service_role;
revoke all on table public.golfers from public, anon, authenticated, service_role;
grant DELETE, INSERT, SELECT, UPDATE on table public.golfers to authenticated;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.golfers to service_role;
revoke all on table public.profiles from public, anon, authenticated, service_role;
grant SELECT on table public.profiles to authenticated;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.profiles to service_role;
revoke all on table public.round_players from public, anon, authenticated, service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.round_players to anon;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.round_players to authenticated;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.round_players to service_role;
revoke all on table public.rounds from public, anon, authenticated, service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.rounds to anon;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.rounds to authenticated;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.rounds to service_role;
revoke all on table public.scores from public, anon, authenticated, service_role;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.scores to anon;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.scores to authenticated;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.scores to service_role;
revoke all on table public.trips from public, anon, authenticated, service_role;
grant DELETE, INSERT, SELECT, UPDATE on table public.trips to authenticated;
grant DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on table public.trips to service_role;
revoke all on function public.admin_get_golfer(p_golfer_id uuid) from public, anon, authenticated, service_role;
grant execute on function public.admin_get_golfer(p_golfer_id uuid) to authenticated;
grant execute on function public.admin_get_golfer(p_golfer_id uuid) to service_role;
revoke all on function public.admin_me() from public, anon, authenticated, service_role;
grant execute on function public.admin_me() to authenticated;
grant execute on function public.admin_me() to service_role;
revoke all on function public.admin_save_profile(p_golfer_id uuid, p_profile jsonb) from public, anon, authenticated, service_role;
grant execute on function public.admin_save_profile(p_golfer_id uuid, p_profile jsonb) to authenticated;
grant execute on function public.admin_save_profile(p_golfer_id uuid, p_profile jsonb) to service_role;
revoke all on function public.admin_set_locked_answer(p_golfer_id uuid, p_answer text) from public, anon, authenticated, service_role;
grant execute on function public.admin_set_locked_answer(p_golfer_id uuid, p_answer text) to authenticated;
grant execute on function public.admin_set_locked_answer(p_golfer_id uuid, p_answer text) to service_role;
revoke all on function public.admin_set_share(p_golfer_id uuid, p_confirmed boolean) from public, anon, authenticated, service_role;
grant execute on function public.admin_set_share(p_golfer_id uuid, p_confirmed boolean) to authenticated;
grant execute on function public.admin_set_share(p_golfer_id uuid, p_confirmed boolean) to service_role;
revoke all on function public.answers_snapshot(p_golfer_id uuid) from public, anon, authenticated, service_role;
grant execute on function public.answers_snapshot(p_golfer_id uuid) to service_role;
revoke all on function public.apply_profile(p_golfer_id uuid, p_profile jsonb) from public, anon, authenticated, service_role;
grant execute on function public.apply_profile(p_golfer_id uuid, p_profile jsonb) to service_role;
revoke all on function public.claim_admin() from public, anon, authenticated, service_role;
grant execute on function public.claim_admin() to authenticated;
grant execute on function public.claim_admin() to service_role;
revoke all on function public.claim_profile(p_slug text, p_name text, p_passcode text) from public, anon, authenticated, service_role;
grant execute on function public.claim_profile(p_slug text, p_name text, p_passcode text) to anon;
grant execute on function public.claim_profile(p_slug text, p_name text, p_passcode text) to authenticated;
grant execute on function public.claim_profile(p_slug text, p_name text, p_passcode text) to service_role;
revoke all on function public.confirm_share(p_slug text, p_token uuid, p_passcode text, p_via text, p_estimate text) from public, anon, authenticated, service_role;
grant execute on function public.confirm_share(p_slug text, p_token uuid, p_passcode text, p_via text, p_estimate text) to anon;
grant execute on function public.confirm_share(p_slug text, p_token uuid, p_passcode text, p_via text, p_estimate text) to authenticated;
grant execute on function public.confirm_share(p_slug text, p_token uuid, p_passcode text, p_via text, p_estimate text) to service_role;
revoke all on function public.gate_open(p_trip_id uuid, p_passcode text) from public, anon, authenticated, service_role;
grant execute on function public.gate_open(p_trip_id uuid, p_passcode text) to service_role;
revoke all on function public.get_board(p_slug text, p_passcode text) from public, anon, authenticated, service_role;
grant execute on function public.get_board(p_slug text, p_passcode text) to anon;
grant execute on function public.get_board(p_slug text, p_passcode text) to authenticated;
grant execute on function public.get_board(p_slug text, p_passcode text) to service_role;
revoke all on function public.get_cup(p_slug text, p_passcode text) from public, anon, authenticated, service_role;
grant execute on function public.get_cup(p_slug text, p_passcode text) to anon;
grant execute on function public.get_cup(p_slug text, p_passcode text) to authenticated;
grant execute on function public.get_cup(p_slug text, p_passcode text) to service_role;
revoke all on function public.get_me(p_slug text, p_token uuid, p_passcode text) from public, anon, authenticated, service_role;
grant execute on function public.get_me(p_slug text, p_token uuid, p_passcode text) to anon;
grant execute on function public.get_me(p_slug text, p_token uuid, p_passcode text) to authenticated;
grant execute on function public.get_me(p_slug text, p_token uuid, p_passcode text) to service_role;
revoke all on function public.get_public_profile(p_slug text, p_golfer_id uuid, p_passcode text) from public, anon, authenticated, service_role;
grant execute on function public.get_public_profile(p_slug text, p_golfer_id uuid, p_passcode text) to anon;
grant execute on function public.get_public_profile(p_slug text, p_golfer_id uuid, p_passcode text) to authenticated;
grant execute on function public.get_public_profile(p_slug text, p_golfer_id uuid, p_passcode text) to service_role;
revoke all on function public.get_round(p_slug text, p_passcode text, p_round_id uuid) from public, anon, authenticated, service_role;
grant execute on function public.get_round(p_slug text, p_passcode text, p_round_id uuid) to anon;
grant execute on function public.get_round(p_slug text, p_passcode text, p_round_id uuid) to authenticated;
grant execute on function public.get_round(p_slug text, p_passcode text, p_round_id uuid) to service_role;
revoke all on function public.get_rounds(p_slug text, p_passcode text) from public, anon, authenticated, service_role;
grant execute on function public.get_rounds(p_slug text, p_passcode text) to anon;
grant execute on function public.get_rounds(p_slug text, p_passcode text) to authenticated;
grant execute on function public.get_rounds(p_slug text, p_passcode text) to service_role;
revoke all on function public.get_settings(p_slug text) from public, anon, authenticated, service_role;
grant execute on function public.get_settings(p_slug text) to anon;
grant execute on function public.get_settings(p_slug text) to authenticated;
grant execute on function public.get_settings(p_slug text) to service_role;
revoke all on function public.get_suggestions(p_slug text, p_token uuid, p_passcode text) from public, anon, authenticated, service_role;
grant execute on function public.get_suggestions(p_slug text, p_token uuid, p_passcode text) to anon;
grant execute on function public.get_suggestions(p_slug text, p_token uuid, p_passcode text) to authenticated;
grant execute on function public.get_suggestions(p_slug text, p_token uuid, p_passcode text) to service_role;
revoke all on function public.golfer_ready(p_golfer_id uuid) from public, anon, authenticated, service_role;
grant execute on function public.golfer_ready(p_golfer_id uuid) to service_role;
revoke all on function public.is_admin() from public, anon, authenticated, service_role;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_admin() to service_role;
revoke all on function public.log_organizer_change() from public, anon, authenticated, service_role;
grant execute on function public.log_organizer_change() to service_role;
revoke all on function public.mark_deposit_sent(p_slug text, p_token uuid, p_passcode text, p_sent boolean) from public, anon, authenticated, service_role;
grant execute on function public.mark_deposit_sent(p_slug text, p_token uuid, p_passcode text, p_sent boolean) to anon;
grant execute on function public.mark_deposit_sent(p_slug text, p_token uuid, p_passcode text, p_sent boolean) to authenticated;
grant execute on function public.mark_deposit_sent(p_slug text, p_token uuid, p_passcode text, p_sent boolean) to service_role;
revoke all on function public.name_key(p_name text) from public, anon, authenticated, service_role;
grant execute on function public.name_key(p_name text) to anon;
grant execute on function public.name_key(p_name text) to authenticated;
grant execute on function public.name_key(p_name text) to public;
grant execute on function public.name_key(p_name text) to service_role;
revoke all on function public.name_taken(p_slug text, p_name text, p_token uuid, p_passcode text) from public, anon, authenticated, service_role;
grant execute on function public.name_taken(p_slug text, p_name text, p_token uuid, p_passcode text) to anon;
grant execute on function public.name_taken(p_slug text, p_name text, p_token uuid, p_passcode text) to authenticated;
grant execute on function public.name_taken(p_slug text, p_name text, p_token uuid, p_passcode text) to service_role;
revoke all on function public.save_profile(p_slug text, p_token uuid, p_passcode text, p_profile jsonb) from public, anon, authenticated, service_role;
grant execute on function public.save_profile(p_slug text, p_token uuid, p_passcode text, p_profile jsonb) to anon;
grant execute on function public.save_profile(p_slug text, p_token uuid, p_passcode text, p_profile jsonb) to authenticated;
grant execute on function public.save_profile(p_slug text, p_token uuid, p_passcode text, p_profile jsonb) to service_role;
revoke all on function public.save_score(p_slug text, p_token uuid, p_passcode text, p_round_id uuid, p_golfer_id uuid, p_hole integer, p_strokes integer, p_putts integer, p_fairway boolean, p_gir boolean, p_penalties integer) from public, anon, authenticated, service_role;
grant execute on function public.save_score(p_slug text, p_token uuid, p_passcode text, p_round_id uuid, p_golfer_id uuid, p_hole integer, p_strokes integer, p_putts integer, p_fairway boolean, p_gir boolean, p_penalties integer) to anon;
grant execute on function public.save_score(p_slug text, p_token uuid, p_passcode text, p_round_id uuid, p_golfer_id uuid, p_hole integer, p_strokes integer, p_putts integer, p_fairway boolean, p_gir boolean, p_penalties integer) to authenticated;
grant execute on function public.save_score(p_slug text, p_token uuid, p_passcode text, p_round_id uuid, p_golfer_id uuid, p_hole integer, p_strokes integer, p_putts integer, p_fairway boolean, p_gir boolean, p_penalties integer) to service_role;
revoke all on function public.scoring_actor(p_trip_id uuid, p_token uuid) from public, anon, authenticated, service_role;
grant execute on function public.scoring_actor(p_trip_id uuid, p_token uuid) to anon;
grant execute on function public.scoring_actor(p_trip_id uuid, p_token uuid) to authenticated;
grant execute on function public.scoring_actor(p_trip_id uuid, p_token uuid) to service_role;
revoke all on function public.set_admin_golfer(p_golfer_id uuid) from public, anon, authenticated, service_role;
grant execute on function public.set_admin_golfer(p_golfer_id uuid) to authenticated;
grant execute on function public.set_admin_golfer(p_golfer_id uuid) to service_role;
revoke all on function public.set_round_tee(p_slug text, p_token uuid, p_passcode text, p_round_id uuid, p_golfer_id uuid, p_tee text) from public, anon, authenticated, service_role;
grant execute on function public.set_round_tee(p_slug text, p_token uuid, p_passcode text, p_round_id uuid, p_golfer_id uuid, p_tee text) to anon;
grant execute on function public.set_round_tee(p_slug text, p_token uuid, p_passcode text, p_round_id uuid, p_golfer_id uuid, p_tee text) to authenticated;
grant execute on function public.set_round_tee(p_slug text, p_token uuid, p_passcode text, p_round_id uuid, p_golfer_id uuid, p_tee text) to service_role;
revoke all on function public.start_round(p_slug text, p_token uuid, p_passcode text, p_name text, p_course_id text, p_players jsonb, p_cup_round text) from public, anon, authenticated, service_role;
grant execute on function public.start_round(p_slug text, p_token uuid, p_passcode text, p_name text, p_course_id text, p_players jsonb, p_cup_round text) to anon;
grant execute on function public.start_round(p_slug text, p_token uuid, p_passcode text, p_name text, p_course_id text, p_players jsonb, p_cup_round text) to authenticated;
grant execute on function public.start_round(p_slug text, p_token uuid, p_passcode text, p_name text, p_course_id text, p_players jsonb, p_cup_round text) to service_role;
revoke all on function public.submit_feedback(p_slug text, p_token uuid, p_message text, p_passcode text) from public, anon, authenticated, service_role;
grant execute on function public.submit_feedback(p_slug text, p_token uuid, p_message text, p_passcode text) to anon;
grant execute on function public.submit_feedback(p_slug text, p_token uuid, p_message text, p_passcode text) to authenticated;
grant execute on function public.submit_feedback(p_slug text, p_token uuid, p_message text, p_passcode text) to service_role;
revoke all on function public.submit_response(p_slug text, p_token uuid, p_name text, p_status text, p_answers jsonb, p_passcode text) from public, anon, authenticated, service_role;
grant execute on function public.submit_response(p_slug text, p_token uuid, p_name text, p_status text, p_answers jsonb, p_passcode text) to anon;
grant execute on function public.submit_response(p_slug text, p_token uuid, p_name text, p_status text, p_answers jsonb, p_passcode text) to authenticated;
grant execute on function public.submit_response(p_slug text, p_token uuid, p_name text, p_status text, p_answers jsonb, p_passcode text) to service_role;
revoke all on function public.toggle_suggestion_vote(p_slug text, p_token uuid, p_feedback_id uuid, p_passcode text) from public, anon, authenticated, service_role;
grant execute on function public.toggle_suggestion_vote(p_slug text, p_token uuid, p_feedback_id uuid, p_passcode text) to anon;
grant execute on function public.toggle_suggestion_vote(p_slug text, p_token uuid, p_feedback_id uuid, p_passcode text) to authenticated;
grant execute on function public.toggle_suggestion_vote(p_slug text, p_token uuid, p_feedback_id uuid, p_passcode text) to service_role;
