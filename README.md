# SETLOG

Personal workout + body-weight tracker. Next.js (App Router) frontend, Supabase Postgres backend, deploys on Vercel.

Single-user for now — no login. The database is locked down with Row Level Security and zero
policies, so the only way in is through this app's own API routes using the Supabase **service
role key**, which is never sent to the browser.

## 1. Create the Supabase project

1. Go to [supabase.com](https://supabase.com) → New project.
2. Once it's up, open **SQL Editor → New query**, paste the contents of `supabase/schema.sql`,
   and run it. This creates all tables, locks them down with RLS, and seeds Push/Pull/Leg Day.
3. Go to **Project Settings → API**. You'll need two values for the next step:
   - **Project URL**
   - **service_role key** (not the `anon` key — keep this secret)

## 2. Configure environment variables

```bash
cp .env.local.example .env.local
```

Fill in:

```
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

## 3. Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## 4. Deploy to Vercel

1. Push this project to a GitHub repo.
2. On [vercel.com](https://vercel.com) → **Add New Project** → import the repo.
3. In the project's **Settings → Environment Variables**, add the same two variables from
   `.env.local` (`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`).
4. Deploy. Vercel auto-detects Next.js — no build config needed.

## Project structure

```
app/
  api/                 API routes (server-side, use the Supabase service role key)
    groups/            CRUD for workout-day groups
    drills/             CRUD for drills within a group
    entries/            Daily log rows (a drill logged on a date) + their 4 sets
    sets/               Update one set's weight/reps
    body-weights/       Weekly body-weight log
    settings/           Global weight-unit preference (kg/lbs)
  components/
    WorkoutTracker.js   The entire UI (client component) — Daily Log, Drill Library,
                         Progress, Dashboard tabs
supabase/
  schema.sql            Run this once in the Supabase SQL editor
```

## Data model notes

- All weights are stored in the database **in kg**, regardless of the display unit. The kg/lbs
  toggle only changes how numbers are shown/entered — it doesn't rewrite anything in the
  database. That keeps historical data correct no matter how many times you switch units.
- The "combined score" used in Progress and Dashboard is an estimated 1RM
  (`weight × (1 + reps/30)`), taking each drill's best set within the selected week.

## Known simplifications (fix later if needed)

- **No auth.** Anyone with the deployed URL and no rate limiting could hit the API routes
  directly (they'd need the URL, not the service key — but there's no login wall). Fine for
  personal use behind a private/unlisted URL; add Supabase Auth before sharing the link widely.
- **Weight/reps save on blur**, not on every keystroke — avoids spamming the API, but a value
  isn't persisted until you click or tab away from the field.
- **PRs, streaks, and other suggested features are not implemented yet** — this scaffold covers
  exactly what was in the last working prototype (Daily Log, Drill Library, Progress, Dashboard).
