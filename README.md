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
| Trip setup | `/setup` | Organizer: a few short steps for the trip's names, colors and logo, dates, schedule, scorecards and lodging |
| Trip desk | `/admin` | Organizer dashboard: golfers, dates, deposits, costs, teams, suggestions and an activity log |

## Set it up

About 10 minutes, no coding. You'll need free accounts at [GitHub](https://github.com), [Vercel](https://vercel.com) and [Supabase](https://supabase.com) (you can sign up for the last two during step 1).

1. **Deploy:** tap the button, and follow Vercel's steps. It copies this kit to your GitHub, makes a free Supabase
   database for it, and puts the site online. The first build sets up the database for you.

   [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fnick-robinett%2Fgolf-trip-kit&project-name=golf-trip&repository-name=golf-trip&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22supabase%22%2C%22productSlug%22%3A%22supabase%22%7D%5D)

2. **Set it up:** open `/setup` on your site and make your organizer login (an email and a password). The first
   person to do this runs the trip, so do it right away. A few short steps fill in the trip's name, colors and logo, dates, schedule,
   scorecards and lodging (the Area map builds itself from your destination, courses and booked house). Then join at `/welcome` like everyone else, and send the link to the group.

Want to change the code later? It's in your own GitHub copy, and every change you push goes live on its own.

### Setting it up by hand

If you'd rather not use the button: make a Supabase project and run all of `supabase/schema.sql`, then
`supabase/seed.sql`, in its SQL Editor. Import your copy of this repo at Vercel, and add two environment variables from
Supabase → Project Settings → API Keys: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and
`SUPABASE_SECRET_KEY` (the secret key only ever stays on the server; it's what makes your organizer login). Then do
step 2 above.

### Forgot your password?

On the sign-in page, tap "Email me a sign-in link instead". For that email link to come back to your site, Supabase
needs your site's address once: in Supabase → Authentication → URL Configuration, set the Site URL to your site
(for example `https://golf-trip.vercel.app`).

### How the database gets set up

Each build runs `scripts/setup-db.mjs` first. If the database is empty, it creates the tables and your trip from the
`supabase/` files. If the trip is already there, it does nothing, so your data is never touched. It uses
`POSTGRES_URL_NON_POOLING`, which the Supabase integration adds; without it, it skips. If setup fails, the build
still finishes and the log says why; redeploy to try again.

### Make it yours (optional)

Everything in Trip setup (`/setup`) can be changed later from the Trip desk, and the site updates as soon as you save.
It's stored in the database (the `settings` column on your trip). Until you save a part, the site uses the starting
values in these files, so a brand-new site works before setup:

| What | Settings key | Starting values |
| --- | --- | --- |
| Trip name, place, year, organizer, the house, the trophy | `site` | `lib/site.ts` |
| Rounds, formats and points | `rounds` | `lib/cup.ts` |
| Flights and the team draw | `flights`, `draw` | `lib/cup.ts` |
| Scorecards (par, stroke index, tees, rating and slope) | `courses` | `lib/courses.ts` (a par-72 template) |
| Area map: center and pins (built automatically, see `app/api/map`) | `origin`, `places` | `lib/places.ts` (demo pins until setup) |
| Lodging example and photos | `lodging` | `lib/lodging.ts`, `public/lodging/` |
| Colors (five presets, or your own accent) and logo | `theme` | `lib/theme.ts` (Midnight, no logo) |
| Background photos | | `public/photos/` (The Cup and the Area map); other pages use a drawing in your colors |

Costs, the deposit and its due date, the house once booked, announcements, captains, teams and an optional passcode are all set on the Trip desk.

## Run it on your computer

You'll need Node 20 or later.

```bash
npm install
npm run dev
```

Put your two Supabase values in `.env.local` first (`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`), then open http://localhost:3000.
`.env*` files are git-ignored. Never commit keys.

`node scripts/check-schema.mjs` (after `npm i --no-save @electric-sql/pglite@0.2.17`) rebuilds the database from the
SQL files in a throwaway local Postgres, to prove they work.

## Built with

Next.js and React (TypeScript), Supabase (Postgres, with guests acting only through locked-down database functions),
MapLibre GL with OpenFreeMap tiles, and Vercel for hosting.

## Credits

Photos via Wikimedia Commons (Brandonrush, CC0). Map data and address search (Nominatim) © OpenStreetMap contributors.

## License

MIT. See [LICENSE](LICENSE).
