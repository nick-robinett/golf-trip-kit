-- Starter data for your trip. Run once, after supabase/schema.sql, in the Supabase SQL Editor.
-- The values marked EDIT can stay as they are: Trip setup (/setup) changes the name and headcount, and adds or removes dates. Everything else (costs, deposit, the house, the announcement,
-- captains and teams) is set later on the Trip desk at /admin.
--
-- The slug must match TRIP_SLUG in lib/board.ts (that's how the app finds its trip).

with trip as (
  insert into public.trips (slug, name, tagline, max_golfers, min_golfers, rsvp_deadline)
  values (
    'golf-trip',                          -- keep this unless you also change TRIP_SLUG
    'Scottsdale, Arizona',                -- EDIT: where you're going (shown as the big title)
    'Our Golf Trip · 2027',               -- EDIT: the line above it
    12,                                   -- EDIT: most golfers who can say yes
    8,                                    -- EDIT: headcount needed to lock it in
    null                                  -- EDIT (optional): RSVP deadline, e.g. '2027-01-31'
  )
  returning id
)
-- Candidate weekends golfers vote on (Thursday to Sunday). EDIT, add or remove rows.
insert into public.date_windows (trip_id, start_date, end_date)
select trip.id, w.s::date, w.e::date
from trip, (values
  ('2027-04-08', '2027-04-11'),
  ('2027-04-22', '2027-04-25'),
  ('2027-05-06', '2027-05-09')
) as w(s, e);

-- The organizer: open /admin and sign in with your email. The first person to sign in becomes the
-- organizer automatically. Then join the trip at /welcome like any golfer and link yourself on the
-- Trip desk so you can post suggestions too.
