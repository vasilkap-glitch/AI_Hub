-- =====================================================================
-- AI Hub: who may delete a use case
--
-- Before: an author could delete their own use case in ANY status.
-- Now an approved idea must not disappear:
--   author (any role)    only their own use case, only while the status
--                        is Idea
--   reviewer and admin   any use case, in any status and any department
--   manager              never someone else's use case, also not in the
--                        departments they are responsible for
--   employee             never someone else's use case
--   visitor (anon)       nothing (there is no grant and no policy)
--
-- A delete that is not allowed gives no error: the policy hides the row,
-- so 0 rows are deleted.
-- Deleting a use case still deletes its comments (the foreign key of
-- use_case_comments has on delete cascade). Grants do not change.
--
-- Run once in Supabase -> SQL Editor, after
-- 20261224000001_departments_areas.sql.
-- All or nothing: if any statement fails, nothing is saved.
-- =====================================================================

begin;


drop policy use_cases_delete_own on public.use_cases;

create policy use_cases_delete
  on public.use_cases for delete
  to authenticated
  using (
    (user_id = (select auth.uid()) and status = 'Idea')
    or (select public.is_reviewer())
  );


commit;


-- =====================================================================
-- VERIFY (run by hand after the migration)
-- =====================================================================

-- -- Expected: 1 row, use_cases_delete, {authenticated}, with the rule above
-- select policyname, roles, qual
-- from pg_policies
-- where schemaname = 'public' and tablename = 'use_cases' and cmd = 'DELETE';
