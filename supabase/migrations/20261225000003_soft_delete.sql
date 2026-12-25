-- =====================================================================
-- AI Hub: soft delete. A deleted use case stays in the database.
--
-- Before: "Delete" in the app was a real DELETE; the use case and its
--         comments were gone for good.
-- After:  "Delete" is an UPDATE that sets deleted_at and deleted_by.
--   who may delete     as before: the author while the status is Idea;
--                      reviewer and admin any use case, any status
--   who may restore    reviewer and admin
--   who sees it        reviewer and admin; for everyone else (author and
--                      manager too) the use case and its comments are
--                      hidden
--   status             does not change, so a restored use case has the
--                      status it had. "Deleted" is not a status.
--   while deleted      nobody changes the content, status or manager
--                      comment and nobody adds a comment
--   real DELETE        not possible through the API for anyone. In the
--                      SQL Editor it still works and still deletes the
--                      comments too.
--
-- WHEN TO RUN: right before the new app code is merged. Until the new
-- code is live, in the old app:
--   - "Delete" gives an error;
--   - "Review" does not load: use_cases now has two links to profiles
--     (user_id and deleted_by) and the old code does not say which one
--     it means;
--   - reviewer and admin would see deleted use cases in the dashboard
--     and in their own list.
-- The new code does not work without this migration.
--
-- Run in Supabase -> SQL Editor, after
-- 20261225000002_manager_assignment.sql. It is safe to run it again.
-- All or nothing: if any statement fails, nothing is saved.
-- =====================================================================

begin;


-- ---------------------------------------------------------------------
-- 1. Columns
--    deleted_by becomes NULL when that profile is deleted, so a deleted
--    use case may have no deleted_by. The opposite is not allowed.
-- ---------------------------------------------------------------------

alter table public.use_cases
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid
    constraint use_cases_deleted_by_fkey references public.profiles(id) on delete set null;

comment on column public.use_cases.deleted_at is
  'When the use case was deleted; NULL = not deleted. Set only by the trigger protect_use_case_fields.';
comment on column public.use_cases.deleted_by is
  'Who deleted the use case; NULL when not deleted or when that profile no longer exists.';

alter table public.use_cases
  drop constraint if exists use_cases_deleted_check;

alter table public.use_cases
  add constraint use_cases_deleted_check
    check (deleted_by is null or deleted_at is not null);

create index if not exists use_cases_deleted_at_idx on public.use_cases (deleted_at);


-- ---------------------------------------------------------------------
-- 2. Who reads use cases
--    author, manager     only use cases that are not deleted
--    reviewer, admin     all
--
--    Why use_cases_select_own has the part with now(): PostgreSQL checks
--    the changed row against the SELECT policies too. Without it the
--    author's own delete would be refused, because the row disappears
--    for them at that moment. now() is the start of the transaction, so
--    the author passes only inside the transaction that deletes the use
--    case. In every later request the row is hidden.
-- ---------------------------------------------------------------------

drop policy if exists use_cases_select_own on public.use_cases;

create policy use_cases_select_own
  on public.use_cases for select
  to authenticated
  using (
    user_id = (select auth.uid())
    and (
      deleted_at is null
      or (deleted_at = now() and deleted_by = (select auth.uid()))
    )
  );

drop policy if exists use_cases_select_manager on public.use_cases;

create policy use_cases_select_manager
  on public.use_cases for select
  to authenticated
  using (deleted_at is null and (select public.is_manager()));

drop policy if exists use_cases_select_reviewer on public.use_cases;

create policy use_cases_select_reviewer
  on public.use_cases for select
  to authenticated
  using ((select public.is_reviewer()));


-- ---------------------------------------------------------------------
-- 3. No real DELETE through the API
--    The update policies do not change: they reach the row, and the
--    trigger in section 5 decides who may delete and restore.
-- ---------------------------------------------------------------------

drop policy if exists use_cases_delete on public.use_cases;

revoke delete on public.use_cases from anon, authenticated;


-- ---------------------------------------------------------------------
-- 4. Comments
--    Reading: under a deleted use case only reviewer and admin.
--    Adding: nobody under a deleted use case.
-- ---------------------------------------------------------------------

drop policy if exists use_case_comments_select_own on public.use_case_comments;

create policy use_case_comments_select_own
  on public.use_case_comments for select
  to authenticated
  using (
    exists (
      select 1
      from public.use_cases u
      where u.id = use_case_comments.use_case_id
        and u.user_id = (select auth.uid())
        and u.deleted_at is null
    )
  );

drop policy if exists use_case_comments_select_manager on public.use_case_comments;

create policy use_case_comments_select_manager
  on public.use_case_comments for select
  to authenticated
  using (
    (select public.is_manager())
    and exists (
      select 1
      from public.use_cases u
      where u.id = use_case_comments.use_case_id
        and u.deleted_at is null
    )
  );

drop policy if exists use_case_comments_select_reviewer on public.use_case_comments;

create policy use_case_comments_select_reviewer
  on public.use_case_comments for select
  to authenticated
  using ((select public.is_reviewer()));

drop policy if exists use_case_comments_insert_own on public.use_case_comments;

create policy use_case_comments_insert_own
  on public.use_case_comments for insert
  to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1
      from public.use_cases u
      where u.id = use_case_comments.use_case_id
        and u.user_id = (select auth.uid())
        and u.deleted_at is null
    )
  );

drop policy if exists use_case_comments_insert_manager on public.use_case_comments;

create policy use_case_comments_insert_manager
  on public.use_case_comments for insert
  to authenticated
  with check (
    author_id = (select auth.uid())
    and (select public.is_manager())
    and exists (
      select 1
      from public.use_cases u
      where u.id = use_case_comments.use_case_id
        and u.deleted_at is null
    )
  );


-- ---------------------------------------------------------------------
-- 5. Trigger function: the same as in 20261224000001, plus the rules for
--    deleted_at and deleted_by. CREATE OR REPLACE keeps the trigger and
--    the revoked EXECUTE rights. postgres (SQL Editor) is not restricted.
-- ---------------------------------------------------------------------

create or replace function public.protect_use_case_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_content_changed boolean;
  v_status_changed  boolean;
  v_comment_changed boolean;
  v_author_role     text;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'Idea' or new.manager_comment is not null then
      raise exception 'New use cases must start with status Idea and no manager comment'
        using errcode = '42501';
    end if;
    if new.deleted_at is not null or new.deleted_by is not null then
      raise exception 'A new use case cannot be created as deleted'
        using errcode = '42501';
    end if;
    return new;
  end if;

  -- UPDATE
  if new.id <> old.id or new.user_id <> old.user_id or new.created_at <> old.created_at then
    raise exception 'id, user_id and created_at cannot be changed'
      using errcode = '42501';
  end if;

  v_content_changed :=
    (new.title, new.problem, new.ai_tool, new.ai_tool_other, new.area_id, new.hours_saved_per_week)
    is distinct from
    (old.title, old.problem, old.ai_tool, old.ai_tool_other, old.area_id, old.hours_saved_per_week);
  v_status_changed  := new.status is distinct from old.status;
  v_comment_changed := new.manager_comment is distinct from old.manager_comment;

  -- A deleted use case: the only possible change is to restore it.
  if old.deleted_at is not null then
    if not public.is_reviewer() then
      raise exception 'Only a reviewer or admin can restore a deleted use case'
        using errcode = '42501';
    end if;
    if new.deleted_at is not null then
      raise exception 'The use case is deleted. Restore it before changing it'
        using errcode = '42501';
    end if;
    if v_content_changed or v_status_changed or v_comment_changed then
      raise exception 'A use case cannot be restored and changed in the same update'
        using errcode = '42501';
    end if;
    new.deleted_by := null;
    return new;
  end if;

  -- Delete = mark as deleted. The time and the user are set here, whatever was sent.
  if new.deleted_at is not null then
    if not (public.is_reviewer() or (old.user_id = auth.uid() and old.status = 'Idea')) then
      raise exception 'Only the author (while the status is Idea), a reviewer or an admin can delete a use case'
        using errcode = '42501';
    end if;
    if v_content_changed or v_status_changed or v_comment_changed then
      raise exception 'A use case cannot be deleted and changed in the same update'
        using errcode = '42501';
    end if;
    new.deleted_at := now();
    new.deleted_by := auth.uid();
    return new;
  end if;

  if new.deleted_by is not null then
    raise exception 'deleted_by is set only by the database'
      using errcode = '42501';
  end if;

  if v_content_changed and old.user_id is distinct from auth.uid() then
    raise exception 'Only the author can change the content of a use case'
      using errcode = '42501';
  end if;

  if v_content_changed and old.status <> 'Idea' then
    raise exception 'The content is locked because the status is %. Add new information as a comment', old.status
      using errcode = '42501';
  end if;

  if not (v_status_changed or v_comment_changed) then
    return new;
  end if;

  -- From here on: status or manager_comment is being changed.
  if not public.is_manager() then
    raise exception 'Only a manager, reviewer or admin can change status or manager_comment'
      using errcode = '42501';
  end if;

  if v_content_changed then
    raise exception 'Content cannot be changed together with status or manager_comment'
      using errcode = '42501';
  end if;

  if public.is_reviewer() then
    return new;
  end if;

  -- Only role manager is left.
  -- The author's profile is read with the rights of the manager. If a
  -- policy ever hides it, the role is NULL and the change is refused.
  select p.role into v_author_role
  from public.profiles p
  where p.id = old.user_id;

  if v_author_role is null or v_author_role = 'manager' then
    raise exception 'Only a reviewer or admin can change status or manager_comment when the author is a manager'
      using errcode = '42501';
  end if;

  if not public.manages_area(old.area_id) then
    raise exception 'A manager can change status or manager_comment only in their own departments'
      using errcode = '42501';
  end if;

  if v_status_changed
     and (old.status, new.status) not in (
       ('Idea', 'Manager approved'),
       ('Idea', 'Rejected'),
       ('Manager approved', 'Rejected')
     )
  then
    raise exception 'A manager cannot change status from % to %', old.status, new.status
      using errcode = '42501';
  end if;

  return new;
end;
$$;


commit;


-- =====================================================================
-- FOR LATER (by hand in the SQL Editor, only when really needed)
-- =====================================================================

-- -- All deleted use cases
-- select id, title, status, deleted_at, deleted_by
-- from public.use_cases
-- where deleted_at is not null
-- order by deleted_at desc;

-- -- Delete ONE of them for good, together with its comments. No undo.
-- delete from public.use_cases where id = '<id>' and deleted_at is not null;
