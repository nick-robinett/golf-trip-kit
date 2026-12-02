# Golf Trip Kit

A phone-first website for running a group golf trip, from the first invite to the trophy.

Send one link to the group. Everyone joins with their name (no passwords), votes on dates, sends their
deposit and fills in a golfer profile. You run it all from the Trip desk.

## What's in it

| Page | Route | What's there |
| --- | --- | --- |
| Clubhouse | `/` | Trip details, who's in, which dates are leading, the road to the first tee, your announcements and a suggestion box |
| Join | `/welcome` | Sign up with a name, then tap the dates that work |
| The Cup | `/cup` | The weekend's schedule, how to win (team points and flights), teams and live scoring |
| Area map | `/green-book` | Courses, food, supplies and airports, with drive times from the house |
| Lodging | `/lodging` | Where you're staying, with directions once it's booked |
| Profile | `/profile` | Handicap, travel plans and shirt size for each golfer |
| Trip desk | `/admin` | Organizer dashboard: golfers, dates, deposits, costs, teams, suggestions and an activity log |

## Set it up

A one-click setup with a form is on the way. For now it takes about 20 minutes and no coding:

1. **Database (free):** create a project at [supabase.com](https://supabase.com). In its SQL Editor, run all of
   `supabase/schema.sql`, then edit and run `supabase/seed.sql` (trip name, headcount, candidate weekends).
   Under Authentication → URL Configuration, set the Site URL to your site's address.
2. **Name it:** edit `lib/site.ts`: the trip's name, where you're going, the year and your first name.
3. **Host it (free):** import this repo at [vercel.com](https://vercel.com), and add two environment variables
   from Supabase → Project Settings → API: `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_KEY` (the publishable key).
4. **Sign in:** open `/admin` on your new site and sign in with your email. The first person to sign in becomes
   the organizer. Then join at `/welcome` like everyone else, and send the link to the group.

### Make it yours (optional)

The trip's names and plan are saved in the database (the `settings` column on your trip), so every page reads them from there. Until you save your own, the site uses the starting values in these files. A setup form is on the way; for now you can edit the files, or save JSON to `trips.settings` in Supabase (only the parts you change; pages pick it up within a minute).

| What | Settings key | Starting values |
| --- | --- | --- |
| Trip name, place, year, organizer, the house, the trophy | `site` | `lib/site.ts` |
| Rounds, formats and points | `rounds` | `lib/cup.ts` |
| Flights and the team draw | `flights`, `draw` | `lib/cup.ts` |
| Scorecards (par, stroke index, tees, rating and slope) | `courses` | `lib/courses.ts` (a par-72 template) |
| Where drive times start, map pins | `origin`, `places` | `lib/places.ts` (demo pins) |
| Lodging example and photos | `lodging` | `lib/lodging.ts`, `public/lodging/` |
| Colors | | `:root` in `app/globals.css` and `BRAND` in `components/Brand.tsx` |
| Background photos | | `public/photos/` |

Costs, the deposit and its due date, the house once booked, announcements, captains and teams are all set on the Trip desk.

## Run it on your computer

You'll need Node 20 or later.

```bash
npm install
npm run dev
```

Put your two Supabase values in `.env.local` first (same names as above), then open http://localhost:3000.
`.env*` files are git-ignored. Never commit keys.

`node scripts/check-schema.mjs` (after `npm i --no-save @electric-sql/pglite@0.2.17`) rebuilds the database from the
SQL files in a throwaway local Postgres, to prove they work.

## Built with

Next.js and React (TypeScript), Supabase (Postgres, with guests acting only through locked-down database functions),
MapLibre GL with OpenFreeMap tiles, and Vercel for hosting.

## Credits

Photos via Wikimedia Commons (Larry D. Moore, CC BY 4.0; Brandonrush, CC0). Map data © OpenStreetMap contributors.

## License

MIT. See [LICENSE](LICENSE).
