-- =====================================================================
-- AI Use-Case Tracker: dates for the old manager comments (demo data)
-- One-off script. Run in Supabase -> SQL Editor, as postgres, after
-- migration 20261216000001_add_use_case_comments.sql.
--
-- It fills manager_comment_at only where a manager comment exists and
-- has no date yet. These dates are made up.
--   - chosen time: 14 or 15 December 2026, between 08:30 and 16:29,
--     Europe/Skopje, different for each comment
--   - use case created later than the chosen time: 10 to 59 minutes
--     after created_at
--   - never in the future: at most the current time
--
-- Safe to run more than once: the second time it changes nothing.
-- Side effect: updated_at of these rows becomes the current time
-- (trigger use_cases_set_updated_at). The app does not show it.
-- =====================================================================

with numbered as (
  select
    id,
    created_at,
    row_number() over (order by created_at, id)::int as n
  from public.use_cases
  where manager_comment ~ '\S'
    and manager_comment_at is null
),
chosen as (
  select
    id,
    created_at,
    n,
    (
      timestamp '2026-12-14 08:30'
      + make_interval(days => (n - 1) % 2, mins => (n * 47) % 480)
    ) at time zone 'Europe/Skopje' as chosen_at
  from numbered
)
update public.use_cases u
   set manager_comment_at = least(
         case
           when c.chosen_at >= c.created_at then c.chosen_at
           else c.created_at + make_interval(mins => 10 + (n * 13) % 50)
         end,
         now()
       )
  from chosen c
 where u.id = c.id;


-- Result: every manager comment with its date (Skopje time).
-- date_ok must be true in every row.
select
  title,
  manager_comment,
  to_char(created_at         at time zone 'Europe/Skopje', 'YYYY-MM-DD HH24:MI') as created_skopje,
  to_char(manager_comment_at at time zone 'Europe/Skopje', 'YYYY-MM-DD HH24:MI') as comment_skopje,
  coalesce(manager_comment_at >= created_at and manager_comment_at <= now(), false) as date_ok
from public.use_cases
where manager_comment ~ '\S'
order by manager_comment_at;
