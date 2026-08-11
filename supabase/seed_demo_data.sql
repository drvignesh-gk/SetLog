-- Demo data seed: Aug 1 - Sep 30, 2026, on a 4-workout/3-rest repeating cycle
-- (day 0=Push, 1=Pull, 2=Legs, 3=Push, 4-6=rest, repeat)
-- Weights trend upward over the two months with realistic per-set fatigue and noise.
-- Safe to re-run: clears any existing data in this date range first.

DO $$
DECLARE
  d date;
  cycle_day int;
  drill_names text[];
  drill_name text;
  bw numeric;
  entry_id uuid;
  progress numeric;
  i int;
  start_date date := '2026-08-01';
  end_date date := '2026-09-30';
BEGIN
  -- Idempotent: wipe any prior demo data in this window first
  DELETE FROM daily_entries WHERE entry_date BETWEEN start_date AND end_date;
  DELETE FROM body_weights WHERE entry_date BETWEEN start_date AND end_date;

  d := start_date;
  WHILE d <= end_date LOOP
    cycle_day := (d - start_date) % 7;

    IF cycle_day < 4 THEN
      drill_names := CASE cycle_day
        WHEN 0 THEN ARRAY['Bench Press', 'Overhead Press', 'Incline DB Press', 'Triceps Pushdown']
        WHEN 1 THEN ARRAY['Deadlift', 'Barbell Row', 'Lat Pulldown', 'Barbell Curl']
        WHEN 2 THEN ARRAY['Back Squat', 'Romanian Deadlift', 'Leg Press', 'Calf Raise']
        ELSE ARRAY['Bench Press', 'Overhead Press', 'Incline DB Press', 'Triceps Pushdown']
      END;

      progress := 1 + (d - start_date) * 0.0025; -- gentle upward trend over the 2 months

      FOR i IN 1..array_length(drill_names, 1) LOOP
        drill_name := drill_names[i];

        INSERT INTO daily_entries (entry_date, drill_name, position)
        VALUES (d, drill_name, i - 1)
        RETURNING id INTO entry_id;

        bw := CASE drill_name
          WHEN 'Bench Press' THEN 60 WHEN 'Overhead Press' THEN 35
          WHEN 'Incline DB Press' THEN 20 WHEN 'Triceps Pushdown' THEN 25
          WHEN 'Deadlift' THEN 90 WHEN 'Barbell Row' THEN 55
          WHEN 'Lat Pulldown' THEN 45 WHEN 'Barbell Curl' THEN 20
          WHEN 'Back Squat' THEN 70 WHEN 'Romanian Deadlift' THEN 60
          WHEN 'Leg Press' THEN 100 WHEN 'Calf Raise' THEN 40
          ELSE 20
        END;

        INSERT INTO sets (entry_id, set_number, weight_kg, reps)
        SELECT
          entry_id,
          s,
          ROUND((bw * progress * (1 - (s - 1) * 0.03) * (0.97 + random() * 0.06))::numeric, 1),
          GREATEST(4, 8 + floor(random() * 4)::int - 1 - (s - 1))
        FROM generate_series(1, 4) AS s;
      END LOOP;
    END IF;

    d := d + 1;
  END LOOP;

  -- Weekly body-weight log, gentle downward trend with noise
  d := '2026-08-03'; -- first Monday
  WHILE d <= end_date LOOP
    INSERT INTO body_weights (entry_date, weight_kg)
    VALUES (d, ROUND((82 - (d - '2026-08-03'::date) * 0.03 + (random() * 0.6 - 0.3))::numeric, 1))
    ON CONFLICT (entry_date) DO NOTHING;
    d := d + 7;
  END LOOP;
END $$;
