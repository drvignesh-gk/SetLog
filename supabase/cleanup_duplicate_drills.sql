-- One-time cleanup for duplicate drills caused by the double-submission bug
-- (fixed in the app now — this only needs to be run once against existing data).
--
-- Keeps the earliest-created drill per (group, name) match — case-insensitive,
-- ignoring leading/trailing whitespace — and deletes the rest.

delete from drills d
using drills d2
where d.group_id = d2.group_id
  and lower(trim(d.name)) = lower(trim(d2.name))
  and d.created_at > d2.created_at;
