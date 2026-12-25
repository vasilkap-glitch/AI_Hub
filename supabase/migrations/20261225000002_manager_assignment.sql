-- =====================================================================
-- AI Hub: an admin assigns departments to managers in the app
--   1. The area "IT" gets a new name (code and id stay the same)
--   2. manager_departments: an admin may add and delete rows through
--      the API. Everyone else still only reads.
--   3. Only a user with role manager can get a department
--   4. New AI tool: Würth GPT
--
-- Not changed, because it already works:
--   profiles   an admin already reads every profile, through the policy
--              profiles_select_manager (is_manager() = manager or higher)
--   use_cases_ai_tool_other_check   only 'Other' has a tool name, so
--              'Würth GPT' must have NULL there
--   protect_use_case_fields         it does not know the tool names
--
-- Run in Supabase -> SQL Editor, after
-- 20261225000001_wurth_domain_only.sql. It is safe to run it again.
-- All or nothing: if any statement fails, nothing is saved.
-- =====================================================================

begin;


-- ---------------------------------------------------------------------
-- 1. New name of the area "IT"
-- ---------------------------------------------------------------------

update public.areas
   set name_en = 'IT and Development',
       name_mk = 'ИТ и развој'
 where code = 'it';


-- ---------------------------------------------------------------------
-- 2. manager_departments: only an admin adds and deletes rows
--    assigned_by must be the admin who does it, so nobody can write
--    someone else's name. There is no update: an assignment is deleted
--    and added again.
--    A delete that is not allowed gives no error, it deletes 0 rows.
-- ---------------------------------------------------------------------

drop policy if exists manager_departments_insert_admin on public.manager_departments;

create policy manager_departments_insert_admin
  on public.manager_departments for insert
  to authenticated
  with check (
    (select public.is_admin())
    and assigned_by = (select auth.uid())
  );

drop policy if exists manager_departments_delete_admin on public.manager_departments;

create policy manager_departments_delete_admin
  on public.manager_departments for delete
  to authenticated
  using ((select public.is_admin()));

grant insert, delete on public.manager_departments to authenticated;


-- ---------------------------------------------------------------------
-- 3. Trigger: the user who gets a department must have role manager
--    It also applies in the SQL Editor. Existing rows are not checked,
--    and a later change of the role does not delete the rows: without
--    the role they give no rights.
--    The profile is read with the rights of the current user (no
--    security definer), so nobody can use the error to find out the
--    role of a user they may not see.
-- ---------------------------------------------------------------------

create or replace function public.require_manager_role()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_role text;
begin
  select p.role into v_role
  from public.profiles p
  where p.id = new.manager_id;

  -- "is distinct from": a user who does not exist (NULL) is refused too
  if v_role is distinct from 'manager' then
    raise exception 'Only a user with role manager can be assigned to a department'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

-- Only the trigger uses this function; nobody may call it through the API.
revoke execute on function public.require_manager_role() from public, anon, authenticated;

drop trigger if exists manager_departments_require_manager on public.manager_departments;

create trigger manager_departments_require_manager
  before insert on public.manager_departments
  for each row execute function public.require_manager_role();


-- ---------------------------------------------------------------------
-- 4. New AI tool. Existing use cases do not change.
-- ---------------------------------------------------------------------

alter table public.use_cases
  drop constraint if exists use_cases_ai_tool_check;

alter table public.use_cases
  add constraint use_cases_ai_tool_check
    check (ai_tool in ('ChatGPT', 'Claude', 'Copilot', 'Gemini', 'Würth GPT', 'Other'));


commit;
