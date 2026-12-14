-- =====================================================================
-- AI Use-Case Tracker: initial schema
-- Tables, triggers, Row Level Security policies and grants.
-- Run once in Supabase -> SQL Editor, before 20261214000002_seed_departments.sql.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------

create table public.departments (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique check (char_length(trim(name)) > 0),
  created_at timestamptz not null default now()
);

create table public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  full_name     text not null check (char_length(trim(full_name)) > 0),
  department_id uuid references public.departments(id) on delete set null,  -- nullable
  role          text not null default 'employee' check (role in ('employee', 'manager')),
  created_at    timestamptz not null default now()
);

create table public.use_cases (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid()
                         references public.profiles(id) on delete cascade,
  title                text not null check (char_length(trim(title)) between 1 and 200),
  problem              text not null check (char_length(trim(problem)) > 0),
  ai_tool              text not null
                         check (ai_tool in ('ChatGPT', 'Claude', 'Copilot', 'Gemini', 'Other')),
  department_id        uuid not null references public.departments(id) on delete restrict,
  hours_saved_per_week numeric(6,2) not null default 0 check (hours_saved_per_week >= 0),
  status               text not null default 'Idea'
                         check (status in ('Idea', 'Testing', 'In use', 'Rejected')),
  manager_comment      text check (char_length(manager_comment) <= 1000),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create index use_cases_user_id_idx       on public.use_cases (user_id);
create index use_cases_status_idx        on public.use_cases (status);
create index use_cases_department_id_idx on public.use_cases (department_id);
create index profiles_department_id_idx  on public.profiles (department_id);


-- ---------------------------------------------------------------------
-- 2. Helper: is the current user a manager?
--    security definer = runs as the table owner and skips RLS,
--    so policies on profiles that call it do not recurse.
-- ---------------------------------------------------------------------

create function public.is_manager()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'manager'
  );
$$;


-- ---------------------------------------------------------------------
-- 3. Trigger: create a profile for every new sign-up
--    role is always 'employee'.
--    full_name from metadata, fallback: part of the email before '@'.
--    department_id from metadata only if it is a valid uuid of an
--    existing department; otherwise NULL. Never fails the sign-up.
-- ---------------------------------------------------------------------

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_full_name text;
  v_dept_text text;
  v_dept_id   uuid := null;
begin
  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'User'
  );

  v_dept_text := trim(new.raw_user_meta_data ->> 'department_id');

  if v_dept_text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select d.id into v_dept_id
    from public.departments d
    where d.id = v_dept_text::uuid;   -- unknown id -> no row -> stays NULL
  end if;

  insert into public.profiles (id, full_name, department_id, role)
  values (new.id, v_full_name, v_dept_id, 'employee');

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


-- ---------------------------------------------------------------------
-- 4. Trigger: keep use_cases.updated_at current
-- ---------------------------------------------------------------------

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger use_cases_set_updated_at
  before update on public.use_cases
  for each row execute function public.set_updated_at();


-- ---------------------------------------------------------------------
-- 5. Trigger: protect status and manager_comment (option B)
--    - Employees cannot set them on insert or change them on update.
--    - Managers may change only status and manager_comment on other
--      people's rows.
--    - user_id and created_at never change.
--    - Changes made as postgres / service role (Supabase dashboard,
--      SQL Editor, seed scripts) are not restricted.
-- ---------------------------------------------------------------------

create function public.protect_use_case_fields()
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
       and (new.title, new.problem, new.ai_tool, new.department_id, new.hours_saved_per_week)
           is distinct from
           (old.title, old.problem, old.ai_tool, old.department_id, old.hours_saved_per_week)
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

create trigger use_cases_protect_fields
  before insert or update on public.use_cases
  for each row execute function public.protect_use_case_fields();


-- ---------------------------------------------------------------------
-- 6. Trigger: nobody changes role (or id) through the app.
--    Second lock next to the column grant in section 8.
--    The Supabase dashboard runs as postgres and is allowed.
-- ---------------------------------------------------------------------

create function public.protect_profile_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon')
     and (new.role is distinct from old.role or new.id <> old.id)
  then
    raise exception 'You cannot change role'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger profiles_protect_role
  before update on public.profiles
  for each row execute function public.protect_profile_role();


-- ---------------------------------------------------------------------
-- 7. Row Level Security
-- ---------------------------------------------------------------------

alter table public.departments enable row level security;
alter table public.profiles    enable row level security;
alter table public.use_cases   enable row level security;

-- departments: everyone can read (sign-up dropdown); nobody writes via the API
create policy departments_select_all
  on public.departments for select
  to anon, authenticated
  using (true);

-- profiles
create policy profiles_select_own
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()));

create policy profiles_select_manager
  on public.profiles for select
  to authenticated
  using ((select public.is_manager()));

create policy profiles_update_own
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- use_cases
create policy use_cases_select_own
  on public.use_cases for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy use_cases_select_manager
  on public.use_cases for select
  to authenticated
  using ((select public.is_manager()));

create policy use_cases_insert_own
  on public.use_cases for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy use_cases_update_own
  on public.use_cases for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy use_cases_update_manager
  on public.use_cases for update
  to authenticated
  using ((select public.is_manager()))
  with check ((select public.is_manager()));

create policy use_cases_delete_own
  on public.use_cases for delete
  to authenticated
  using (user_id = (select auth.uid()));


-- ---------------------------------------------------------------------
-- 8. Grants for the Data API
--    Grants decide which tables a role can reach at all;
--    RLS (section 7) decides which rows.
-- ---------------------------------------------------------------------

revoke all on public.departments, public.profiles, public.use_cases from anon, authenticated;

grant usage on schema public to anon, authenticated;

-- anon: departments only, read only
grant select on public.departments to anon;

-- authenticated
grant select                            on public.departments to authenticated;
grant select                            on public.profiles    to authenticated;
grant update (full_name, department_id) on public.profiles    to authenticated;
grant select, insert, update, delete    on public.use_cases   to authenticated;

-- functions
revoke execute on function public.is_manager()              from public, anon;
grant  execute on function public.is_manager()              to authenticated;
revoke execute on function public.handle_new_user()         from public, anon, authenticated;
revoke execute on function public.set_updated_at()          from public, anon, authenticated;
revoke execute on function public.protect_use_case_fields() from public, anon, authenticated;
revoke execute on function public.protect_profile_role()    from public, anon, authenticated;
