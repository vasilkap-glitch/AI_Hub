-- =====================================================================
-- AI Hub, phase 1: departments and areas, roles by rank, status flow
--   departments          company departments (new table)
--   areas                areas of work inside a department
--                        (this is the old "departments" table, renamed)
--   manager_departments  which manager is responsible for which department
-- Users and use cases are attached to an AREA (area_id).
--
-- Roles by rank:  employee < manager < reviewer < admin
-- Status flow:    Idea -> Manager approved -> Committee approved ->
--                 In development -> Testing -> In use
--                 (Rejected is possible at any step)
--
-- Run once in Supabase -> SQL Editor, after 20261214000001-000003 and
-- 20261216000001. It runs only on a database without use cases and
-- comments. Existing profiles stay, but their area becomes NULL and the
-- user chooses an area again.
-- The app code that reads department_id stops working after this file:
-- deploy the new app code together with it.
-- All or nothing: if any statement fails, nothing is saved.
-- =====================================================================

begin;


-- ---------------------------------------------------------------------
-- 0. Safety guard: stop if there are use cases or comments.
--    Profiles are allowed.
--    The lock keeps new sign-ups out until this migration is finished.
-- ---------------------------------------------------------------------

lock table public.profiles, public.use_cases, public.use_case_comments
  in access exclusive mode;

do $$
begin
  if exists (select 1 from public.use_cases)
     or exists (select 1 from public.use_case_comments)
  then
    raise exception 'Migration stopped: use_cases and use_case_comments must be empty';
  end if;
end;
$$;


-- ---------------------------------------------------------------------
-- 1. The old "departments" table becomes "areas"
--    Renaming keeps the foreign keys, nullability and on-delete rules:
--      profiles.area_id   nullable, on delete set null
--      use_cases.area_id  not null, on delete restrict
--    departments_name_key and departments_name_check are not renamed:
--    they disappear together with the "name" column in section 2.
-- ---------------------------------------------------------------------

alter table public.departments rename to areas;

-- The old rows are replaced by the seed in section 9. Existing profiles
-- stay: the foreign key (on delete set null) empties their area.
delete from public.areas;

alter table public.areas rename constraint departments_pkey to areas_pkey;
alter policy departments_select_all on public.areas rename to areas_select_all;

alter table public.profiles  rename column department_id to area_id;
alter table public.use_cases rename column department_id to area_id;

alter table public.profiles  rename constraint profiles_department_id_fkey  to profiles_area_id_fkey;
alter table public.use_cases rename constraint use_cases_department_id_fkey to use_cases_area_id_fkey;

alter index public.profiles_department_id_idx  rename to profiles_area_id_idx;
alter index public.use_cases_department_id_idx rename to use_cases_area_id_idx;


-- ---------------------------------------------------------------------
-- 2. New columns of areas (the table is empty, so NOT NULL is safe)
-- ---------------------------------------------------------------------

alter table public.areas
  drop column name,
  add column code          text not null constraint areas_code_key unique,
  add column name_en       text not null,
  add column name_mk       text not null,
  add column short_code    text,
  add column sort_order    int  not null default 0,
  add column department_id uuid not null;


-- ---------------------------------------------------------------------
-- 3. New table: company departments
--    A department that still has areas cannot be deleted.
-- ---------------------------------------------------------------------

create table public.departments (
  id         uuid primary key default gen_random_uuid(),
  code       text unique not null,
  name_en    text not null,
  name_mk    text not null,
  sort_order int not null default 0,
  created_at timestamptz default now()
);

alter table public.areas
  add constraint areas_department_id_fkey
  foreign key (department_id) references public.departments(id) on delete restrict;

create index areas_department_id_idx on public.areas (department_id);


-- ---------------------------------------------------------------------
-- 4. New table: which manager is responsible for which department
--    Many-to-many. This table does not make anyone a manager: that is
--    still profiles.role.
-- ---------------------------------------------------------------------

create table public.manager_departments (
  manager_id    uuid not null references public.profiles(id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete cascade,
  assigned_by   uuid references public.profiles(id) on delete set null,
  assigned_at   timestamptz not null default now(),
  primary key (manager_id, department_id)
);

-- The primary key already covers searches by manager_id.
create index manager_departments_department_id_idx
  on public.manager_departments (department_id);


-- ---------------------------------------------------------------------
-- 5. Row Level Security and grants
--    departments, areas:   everyone can read (sign-up dropdown)
--    manager_departments:  a user reads only their own rows;
--                          reviewer and admin read all rows
--                          (that policy is in section 7, after the
--                          function it uses)
--    Nobody writes to these tables through the API: there is no
--    insert/update/delete policy and no grant. Managers are assigned in
--    the SQL Editor.
--    Supabase gives new tables wide default grants, so everything is
--    revoked first, as in the init migration.
-- ---------------------------------------------------------------------

alter table public.areas               enable row level security;  -- already on, kept explicit
alter table public.departments         enable row level security;
alter table public.manager_departments enable row level security;

-- areas: the policy areas_select_all was renamed in section 1

create policy departments_select_all
  on public.departments for select
  to anon, authenticated
  using (true);

create policy manager_departments_select_own
  on public.manager_departments for select
  to authenticated
  using (manager_id = (select auth.uid()));

revoke all on public.departments, public.areas, public.manager_departments
  from anon, authenticated;

grant select on public.departments, public.areas to anon, authenticated;
grant select on public.manager_departments       to authenticated;

-- profiles: a user may change only their own name and area
revoke update on public.profiles from anon, authenticated;
grant  update (full_name, area_id) on public.profiles to authenticated;


-- ---------------------------------------------------------------------
-- 6. Allowed values: four roles, seven statuses
--    The defaults ('employee', 'Idea') do not change.
-- ---------------------------------------------------------------------

alter table public.profiles
  drop constraint profiles_role_check,
  add  constraint profiles_role_check
    check (role in ('employee', 'manager', 'reviewer', 'admin'));

alter table public.use_cases
  drop constraint use_cases_status_check,
  add  constraint use_cases_status_check
    check (status in ('Idea', 'Manager approved', 'Committee approved',
                      'In development', 'Testing', 'In use', 'Rejected'));

-- author_role is a copy of profiles.role. Without this change every
-- comment written by a reviewer or an admin would be refused.
alter table public.use_case_comments
  drop constraint use_case_comments_author_role_check,
  add  constraint use_case_comments_author_role_check
    check (author_role in ('employee', 'manager', 'reviewer', 'admin'));


-- ---------------------------------------------------------------------
-- 7. Helpers: what may the current user do?
--    security definer = they skip RLS, so policies that call them do not
--    recurse. They answer only about the current user.
-- ---------------------------------------------------------------------

-- Same name as before, so the existing policies keep working.
create or replace function public.is_manager()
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
      and role in ('manager', 'reviewer', 'admin')
  );
$$;

comment on function public.is_manager() is
  'True for manager OR HIGHER (manager, reviewer, admin). It does not check departments: see manages_area().';

create function public.is_reviewer()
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
      and role in ('reviewer', 'admin')
  );
$$;

comment on function public.is_reviewer() is
  'True for reviewer or higher (reviewer, admin).';

create function public.is_admin()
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
      and role = 'admin'
  );
$$;

comment on function public.is_admin() is 'True for admin only.';

create function public.manages_area(p_area uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.areas a
    join public.manager_departments md on md.department_id = a.department_id
    where a.id = p_area
      and md.manager_id = auth.uid()
  );
$$;

comment on function public.manages_area(uuid) is
  'True if the current user is responsible for the department of this area (manager_departments). It does not check the role: use it together with is_manager().';

revoke execute on function public.is_manager()       from public, anon;
revoke execute on function public.is_reviewer()      from public, anon;
revoke execute on function public.is_admin()         from public, anon;
revoke execute on function public.manages_area(uuid) from public, anon;
grant  execute on function public.is_manager()       to authenticated;
grant  execute on function public.is_reviewer()      to authenticated;
grant  execute on function public.is_admin()         to authenticated;
grant  execute on function public.manages_area(uuid) to authenticated;

create policy manager_departments_select_reviewer
  on public.manager_departments for select
  to authenticated
  using ((select public.is_reviewer()));


-- ---------------------------------------------------------------------
-- 8. Trigger functions
--    CREATE OR REPLACE keeps the triggers and the revoked EXECUTE rights.
--    protect_profile_role is not changed: role can be changed only in
--    the SQL Editor.
-- ---------------------------------------------------------------------

-- 8a. Profile for every new sign-up: same as before, but it reads
--     "area_id" from the metadata and checks it against areas.
--     A missing, invalid or unknown id gives NULL; it never fails the
--     sign-up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_full_name text;
  v_area_text text;
  v_area_id   uuid := null;
begin
  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'User'
  );

  v_area_text := trim(new.raw_user_meta_data ->> 'area_id');

  if v_area_text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select a.id into v_area_id
    from public.areas a
    where a.id = v_area_text::uuid;   -- unknown id -> no row -> stays NULL
  end if;

  insert into public.profiles (id, full_name, area_id, role)
  values (new.id, v_full_name, v_area_id, 'employee');

  return new;
end;
$$;

-- 8b. Who may change what in a use case.
--     The policy use_cases_update_manager lets every manager or higher
--     reach every row; this trigger decides what they may change, and
--     answers with a clear error instead of a silent "0 rows".
--
--       id, user_id, created_at   never
--       content columns           only the author, and only while the
--                                 status is Idea; after that everything
--                                 new goes through comments. A reviewer
--                                 or admin unlocks the content by
--                                 setting the status back to Idea.
--       status, reviewer/admin    any value, any department
--       status, manager           only in the departments they are
--                                 responsible for, and only:
--                                   Idea             -> Manager approved
--                                   Idea             -> Rejected
--                                   Manager approved -> Rejected
--                                 and never when the author is a manager
--                                 (their own ideas included): that is
--                                 for reviewer and admin
--       manager_comment           manager in their departments, not when
--                                 the author is a manager;
--                                 reviewer/admin everywhere
--       employee                  never status or manager_comment
--
--     One update may not change the content together with status or
--     manager_comment. A reviewer or admin who is also the author changes
--     the content and the status in two separate updates.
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


-- ---------------------------------------------------------------------
-- 9. Seed. Rows that already exist (same code) are left as they are.
-- ---------------------------------------------------------------------

insert into public.departments (code, name_en, name_mk, sort_order) values
  ('sales',     'Sales',     'Продажба',   1),
  ('category',  'Category',  'Категории',  2),
  ('finance',   'Finance',   'Финансии',   3),
  ('digital',   'Digital',   'Дигитал',    4),
  ('logistics', 'Logistics', 'Логистика',  5),
  ('design',    'Design',    'Дизајн',     6),
  ('other',     'Other',     'Друго',      7)
on conflict (code) do nothing;

-- left join on purpose: a wrong department code gives NULL, and NOT NULL
-- then stops the migration instead of silently skipping the area.
insert into public.areas (code, name_en, name_mk, short_code, department_id, sort_order)
select v.code, v.name_en, v.name_mk, v.short_code, d.id, v.sort_order
from (values
  ('sales-support',    'Sales Support',    'Продажна поддршка',        null,  'sales',     1),
  ('telesales',        'Telesales',        'Телефонска продажба',      'TLS', 'sales',     2),
  ('field-sales',      'Field Sales',      'Теренска продажба',        null,  'sales',     3),
  ('pick-up-shop',     'Pick-up Shop',     'Продавница за подигање',   'PUS', 'sales',     4),
  ('product-category', 'Product Category', 'Категории на производи',   null,  'category',  1),
  ('purchasing',       'Purchasing',       'Набавка',                  null,  'category',  2),
  ('finance',          'Finance',          'Финансии',                 null,  'finance',   1),
  ('customer-care',    'Customer Care',    'Грижа за клиенти',         null,  'finance',   2),
  ('it',               'IT',               'Информатичка технологија', null,  'digital',   1),
  ('digital-sales',    'Digital Sales',    'Дигитална продажба',       null,  'digital',   2),
  ('ai',               'AI',               'Вештачка интелигенција',   null,  'digital',   3),
  ('logistics',        'Logistics',        'Логистика',                null,  'logistics', 1),
  ('design',           'Design',           'Дизајн',                   null,  'design',    1),
  ('other',            'Other',            'Друго',                    null,  'other',     1)
) as v (code, name_en, name_mk, short_code, department_code, sort_order)
left join public.departments d on d.code = v.department_code
on conflict (code) do nothing;


commit;


-- =====================================================================
-- VERIFY (run by hand after the migration, one query at a time)
-- =====================================================================

-- -- Expected: departments 7, areas 14, manager_departments 0
-- select
--   (select count(*) from public.departments)         as departments,
--   (select count(*) from public.areas)               as areas,
--   (select count(*) from public.manager_departments) as manager_departments;

-- -- Every area with its department (14 rows)
-- select d.sort_order, d.code as department, a.code as area,
--        a.sort_order as area_order, a.name_en, a.name_mk, a.short_code
-- from public.areas a
-- join public.departments d on d.id = a.department_id
-- order by d.sort_order, a.sort_order, a.name_en;

-- -- Areas without a department. Expected: 0 rows
-- select a.code
-- from public.areas a
-- left join public.departments d on d.id = a.department_id
-- where d.id is null;

-- -- Profiles are still here, all without an area. Expected: with_area 0
-- select count(*) as profiles, count(area_id) as with_area from public.profiles;
