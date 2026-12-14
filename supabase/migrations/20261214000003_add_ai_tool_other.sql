-- =====================================================================
-- AI Use-Case Tracker: name of the tool when ai_tool = 'Other'
-- Run in Supabase -> SQL Editor after 20261214000001 and 20261214000002.
-- Safe to run once; it does not rename or remove anything.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. New nullable column
-- ---------------------------------------------------------------------

alter table public.use_cases
  add column if not exists ai_tool_other text;

comment on column public.use_cases.ai_tool_other is
  'Name of the AI tool when ai_tool = ''Other'' (trimmed, 1-50 characters). NULL for every other tool. The dashboard still groups these rows under ''Other''.';


-- ---------------------------------------------------------------------
-- 2. Existing rows: give old 'Other' rows a value and clear the
--    column on the rest, so the check below can be added.
--    Runs as postgres, so the protect_use_case_fields trigger allows it.
-- ---------------------------------------------------------------------

update public.use_cases
   set ai_tool_other = 'Not specified'
 where ai_tool = 'Other'
   and (ai_tool_other is null or char_length(trim(ai_tool_other)) = 0);

update public.use_cases
   set ai_tool_other = null
 where ai_tool <> 'Other'
   and ai_tool_other is not null;


-- ---------------------------------------------------------------------
-- 3. Check: 'Other' needs a trimmed, non-empty name of at most 50
--    characters; every other tool must have NULL.
-- ---------------------------------------------------------------------

alter table public.use_cases
  add constraint use_cases_ai_tool_other_check check (
    (ai_tool = 'Other'
      and ai_tool_other is not null
      and ai_tool_other = trim(ai_tool_other)
      and char_length(ai_tool_other) between 1 and 50)
    or
    (ai_tool <> 'Other' and ai_tool_other is null)
  );


-- ---------------------------------------------------------------------
-- 4. Trigger function: add ai_tool_other to the fields a manager may
--    NOT change on other people's use cases. Everything else is the
--    same as in 20261214000001_init_schema.sql.
--    CREATE OR REPLACE keeps the trigger and the revoked EXECUTE rights.
-- ---------------------------------------------------------------------

create or replace function public.protect_use_case_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'Idea' or new.manager_comment is not null then
      raise exception 'New use cases must start with status Idea and no manager comment'
        using errcode = '42501';
    end if;
    return new;
  end if;

  -- UPDATE
  if new.user_id <> old.user_id or new.created_at <> old.created_at then
    raise exception 'user_id and created_at cannot be changed'
      using errcode = '42501';
  end if;

  if public.is_manager() then
    if old.user_id <> auth.uid()
       and (new.title, new.problem, new.ai_tool, new.ai_tool_other, new.department_id, new.hours_saved_per_week)
           is distinct from
           (old.title, old.problem, old.ai_tool, old.ai_tool_other, old.department_id, old.hours_saved_per_week)
    then
      raise exception 'Managers can change only status and manager_comment on other people''s use cases'
        using errcode = '42501';
    end if;
  else
    if new.status is distinct from old.status
       or new.manager_comment is distinct from old.manager_comment
    then
      raise exception 'Only a manager can change status or manager_comment'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;


-- ---------------------------------------------------------------------
-- 5. Permissions: nothing to add.
--    - authenticated has a table-level GRANT select, insert, update,
--      delete on use_cases (migration 1, section 8). A table-level grant
--      covers every column, including this new one.
--    - The RLS policies are row-level (user_id = auth.uid() for the
--      owner, is_manager() for managers), so they apply unchanged.
--    - anon still has no access to use_cases.
-- ---------------------------------------------------------------------
