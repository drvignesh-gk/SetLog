-- SETLOG schema
-- Run this once in the Supabase SQL editor (Project > SQL Editor > New query).

create extension if not exists "pgcrypto";

-- Workout day groups, e.g. "Push Day", "Pull Day"
create table if not exists groups (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  position int not null default 0,
  created_at timestamptz not null default now()
);

-- Drills that belong to a group
create table if not exists drills (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups(id) on delete cascade,
  name text not null,
  position int not null default 0,
  created_at timestamptz not null default now()
);

-- One row per drill logged on a given date (the Daily Log grid rows)
create table if not exists daily_entries (
  id uuid primary key default gen_random_uuid(),
  entry_date date not null,
  drill_name text not null,
  position int not null default 0,
  created_at timestamptz not null default now()
);
alter table daily_entries add column if not exists skipped boolean not null default false;
create index if not exists daily_entries_date_idx on daily_entries (entry_date);

-- The 4 sets per daily_entries row. Weight is always stored in kg;
-- the frontend converts to/from lbs for display based on app_settings.weight_unit.
create table if not exists sets (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references daily_entries(id) on delete cascade,
  set_number int not null check (set_number between 1 and 4),
  weight_kg numeric,
  reps int,
  unique (entry_id, set_number)
);

-- Weekly body weight log. Stored in kg; converted for display like sets.
create table if not exists body_weights (
  entry_date date primary key,
  weight_kg numeric not null
);

-- Explicit rest-day markers. A date here means "intentionally not working out",
-- distinct from a date with no rows (which just means nothing was logged).
create table if not exists rest_days (
  entry_date date primary key
);

-- A date here means that day's log has been marked complete/locked.
create table if not exists locked_days (
  entry_date date primary key
);

-- Monthly session target per workout-day group (e.g. Push Day -> 8 sessions/month)
create table if not exists group_goals (
  group_id uuid primary key references groups(id) on delete cascade,
  target_sessions int not null
);

-- Single-row settings table (app is single-user for now)
create table if not exists app_settings (
  id int primary key default 1,
  weight_unit text not null default 'kg' check (weight_unit in ('kg', 'lbs')),
  weekly_session_goal int,
  target_weight_kg numeric,
  constraint single_row check (id = 1)
);
insert into app_settings (id, weight_unit) values (1, 'kg') on conflict (id) do nothing;
-- Safe to re-run on an existing install: adds new columns if they aren't there yet
alter table app_settings add column if not exists weekly_session_goal int;
alter table app_settings add column if not exists target_weight_kg numeric;

-- Row Level Security: enabled with NO policies.
-- This blocks all access via the public anon key from the browser.
-- The Next.js API routes use the service role key (server-side only),
-- which bypasses RLS entirely — that's the only way in or out of these tables.
alter table groups enable row level security;
alter table drills enable row level security;
alter table daily_entries enable row level security;
alter table sets enable row level security;
alter table body_weights enable row level security;
alter table rest_days enable row level security;
alter table locked_days enable row level security;
alter table group_goals enable row level security;
alter table app_settings enable row level security;

-- Seed default groups + drills (safe to skip/edit before running)
insert into groups (name, position) values
  ('Push Day', 0), ('Pull Day', 1), ('Leg Day', 2)
on conflict (name) do nothing;

insert into drills (group_id, name, position)
select g.id, d.name, d.position
from groups g
join (values
  ('Push Day', 'Bench Press', 0),
  ('Push Day', 'Overhead Press', 1),
  ('Push Day', 'Incline DB Press', 2),
  ('Push Day', 'Triceps Pushdown', 3),
  ('Pull Day', 'Deadlift', 0),
  ('Pull Day', 'Barbell Row', 1),
  ('Pull Day', 'Lat Pulldown', 2),
  ('Pull Day', 'Barbell Curl', 3),
  ('Leg Day', 'Back Squat', 0),
  ('Leg Day', 'Romanian Deadlift', 1),
  ('Leg Day', 'Leg Press', 2),
  ('Leg Day', 'Calf Raise', 3)
) as d(group_name, name, position) on d.group_name = g.name
on conflict do nothing;
