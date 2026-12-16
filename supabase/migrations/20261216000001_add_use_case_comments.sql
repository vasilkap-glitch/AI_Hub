-- =====================================================================
-- AI Use-Case Tracker: reply thread under each use case
--   1. use_cases.manager_comment_at: when the manager comment was written
--   2. use_case_comments: replies of the employee and the manager
-- Run once in Supabase -> SQL Editor, after 20261214000001-000003.
-- It only adds things: manager_comment, protect_use_case_fields and the
-- existing policies and grants are not changed.
-- All or nothing: if any statement fails, nothing is saved.
-- =====================================================================

begin;


-- ---------------------------------------------------------------------
-- 1. Date and time of the manager comment
-- ---------------------------------------------------------------------

alter table public.use_cases
  add column manager_comment_at timestamptz;

comment on column public.use_cases.manager_comment_at is
  'When manager_comment was last written. Set only by the trigger use_cases_set_manager_comment_at; NULL when there is no comment.';

-- The value is always decided here, never by the browser:
--   comment removed or empty -> NULL
--   comment added or changed -> now
--   comment not changed      -> the old value stays, whatever was sent
-- Only postgres / service role (SQL Editor, seed scripts) may set the
-- date by hand, and only while the comment text itself is not changed.
create function public.set_manager_comment_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.manager_comment is null or new.manager_comment !~ '\S' then
    new.manager_comment_at := null;
  elsif tg_op = 'INSERT' then
    new.manager_comment_at := now();
  elsif new.manager_comment is distinct from old.manager_comment then
    new.manager_comment_at := now();
  elsif current_user in ('authenticated', 'anon') then
    new.manager_comment_at := old.manager_comment_at;
  end if;

  return new;
end;
$$;

create trigger use_cases_set_manager_comment_at
  before insert or update on public.use_cases
  for each row execute function public.set_manager_comment_at();


-- ---------------------------------------------------------------------
-- 2. Table for the replies
--    author_name and author_role are copies made when the message is
--    sent, so the employee sees the manager's name without access to
--    the manager's profile.
--    If the author's account is deleted, the message stays and
--    author_id becomes NULL.
-- ---------------------------------------------------------------------

create table public.use_case_comments (
  id          uuid primary key default gen_random_uuid(),
  use_case_id uuid not null references public.use_cases(id) on delete cascade,
  author_id   uuid references auth.users(id) on delete set null,
  author_name text not null,
  author_role text not null check (author_role in ('employee', 'manager')),
  body        text not null check (char_length(body) between 1 and 1000 and body ~ '\S'),
  created_at  timestamptz not null default now()
);

create index use_case_comments_use_case_id_created_at_idx
  on public.use_case_comments (use_case_id, created_at);


-- ---------------------------------------------------------------------
-- 3. Trigger: the database fills in the author and the time
--    Runs with the rights of the logged-in user, who may read their own
--    profile. postgres / service role are not restricted.
-- ---------------------------------------------------------------------

create function public.set_use_case_comment_author()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_name text;
  v_role text;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  select p.full_name, p.role
    into v_name, v_role
  from public.profiles p
  where p.id = auth.uid();

  if not found then
    raise exception 'Only a logged-in user with a profile can send a message'
      using errcode = '42501';
  end if;

  new.author_id   := auth.uid();
  new.author_name := v_name;
  new.author_role := v_role;
  new.created_at  := now();

  return new;
end;
$$;

create trigger use_case_comments_set_author
  before insert on public.use_case_comments
  for each row execute function public.set_use_case_comment_author();


-- ---------------------------------------------------------------------
-- 4. Row Level Security
--    Only the owner of the use case and managers can read and add.
--    There is no update or delete policy: nobody can edit or delete a
--    message through the app.
-- ---------------------------------------------------------------------

alter table public.use_case_comments enable row level security;

create policy use_case_comments_select_own
  on public.use_case_comments for select
  to authenticated
  using (
    exists (
      select 1
      from public.use_cases u
      where u.id = use_case_comments.use_case_id
        and u.user_id = (select auth.uid())
    )
  );

create policy use_case_comments_select_manager
  on public.use_case_comments for select
  to authenticated
  using ((select public.is_manager()));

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
    )
  );

create policy use_case_comments_insert_manager
  on public.use_case_comments for insert
  to authenticated
  with check (
    author_id = (select auth.uid())
    and (select public.is_manager())
  );


-- ---------------------------------------------------------------------
-- 5. Grants
--    Second lock next to the trigger: the app may send only use_case_id
--    and body. Sending author_id, author_name, author_role or
--    created_at is refused with error 42501.
--    anon gets nothing.
-- ---------------------------------------------------------------------

revoke all on public.use_case_comments from anon, authenticated;

grant select                     on public.use_case_comments to authenticated;
grant insert (use_case_id, body) on public.use_case_comments to authenticated;

revoke execute on function public.set_manager_comment_at()      from public, anon, authenticated;
revoke execute on function public.set_use_case_comment_author() from public, anon, authenticated;


commit;
