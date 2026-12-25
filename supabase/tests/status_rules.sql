-- =====================================================================
-- AI Hub: security tests for roles, departments and the status flow
-- Run the whole file in Supabase -> SQL Editor, as postgres, after
-- migration 20261224000001_departments_areas.sql.
--
-- Nothing is saved: everything runs in one transaction that ends with
-- ROLLBACK, and every single test is also undone right after it runs.
-- The fake users, departments, areas and use cases are created here, so
-- the file does not need any existing data and does not touch it.
--
-- Fake data:
--   department A  areas A1 and A2   the manager is responsible for it
--   department B  area  B1          the manager is NOT responsible for it
--   users: employee, manager, second manager (also responsible for
--          department A), reviewer, admin
--   in every area one use case of the employee in each of the 7 statuses;
--   in area A1 also 7 of the manager, the reviewer and the admin
--
-- Result: one table. The first row is the summary, then any FAIL rows,
-- then the rest; every row must say PASS.
-- 'refused (42501)' = no permission, 'refused (23514)' = the value is
-- not in the list of allowed values.
-- =====================================================================

begin;

create temp table test_results (
  test_no  int generated always as identity,
  test     text,
  expected text,
  actual   text
) on commit drop;

-- grp: the area ('A1', 'A2', 'B1': author is the employee) or the author
-- ('manager', 'reviewer', 'admin': all in area A1)
create temp table test_cases (
  grp     text,
  status  text,
  id      uuid default gen_random_uuid()
) on commit drop;


-- ---------------------------------------------------------------------
-- Runs one statement as the given user and returns what happened.
--   p_role: 'authenticated' (logged in) or 'anon' (signed out)
--   SELECT / WITH  -> the returned value
--   DO             -> 'done'
--   other commands -> the number of changed rows
--   an error       -> 'refused (<code>)'
-- The inner block always ends with an exception, so the role, the user
-- and any change made by the test are undone.
-- ---------------------------------------------------------------------

create function pg_temp.try_as(p_role text, p_user uuid, p_sql text)
returns text
language plpgsql
as $$
declare
  v_actual   text;
  v_rows     bigint;
  v_switched boolean := false;
begin
  begin
    perform set_config(
      'request.jwt.claims',
      json_strip_nulls(json_build_object('sub', p_user, 'role', p_role))::text,
      true
    );
    perform set_config('role', p_role, true);
    v_switched := true;

    if p_sql ~* '^\s*(select|with)\s' then
      execute p_sql into v_actual;
      v_actual := coalesce(v_actual, '(no value)');
    elsif p_sql ~* '^\s*do\s' then
      execute p_sql;
      v_actual := 'done';
    else
      execute p_sql;
      get diagnostics v_rows = row_count;
      v_actual := v_rows || ' row(s)';
    end if;

    raise exception using errcode = 'UNDO1', message = 'undo this test';
  exception
    when sqlstate 'UNDO1' then
      null;
    when others then
      if v_switched then
        v_actual := 'refused (' || sqlstate || ')';
      else
        v_actual := 'TEST ERROR, could not switch user: ' || sqlerrm;
      end if;
  end;

  return v_actual;
end;
$$;

create function pg_temp.run_test(p_test text, p_role text, p_user uuid, p_sql text, p_expected text)
returns void
language sql
as $$
  insert into test_results (test, expected, actual)
  values (p_test, p_expected, pg_temp.try_as(p_role, p_user, p_sql));
$$;


-- ---------------------------------------------------------------------
-- Tries all 42 status changes (7 x 6) in one group as the given user.
-- Returns the ones that worked, or 'none' / 'all 42'. Anything that is
-- neither '1 row(s)' nor 'refused (42501)' is written out, so it can
-- never be mistaken for a normal refusal.
-- ---------------------------------------------------------------------

create function pg_temp.allowed_changes(p_user uuid, p_grp text)
returns text
language plpgsql
as $$
declare
  r         record;
  v_actual  text;
  v_total   int := 0;
  v_allowed text[] := '{}';
  v_strange text[] := '{}';
begin
  for r in
    select f.id, f.status as from_status, t.status as to_status
    from test_cases f
    join test_cases t on t.grp = f.grp and t.status <> f.status
    where f.grp = p_grp
    order by f.status, t.status
  loop
    v_total  := v_total + 1;
    v_actual := pg_temp.try_as('authenticated', p_user,
      format('update public.use_cases set status = %L where id = %L', r.to_status, r.id));

    if v_actual = '1 row(s)' then
      v_allowed := v_allowed || (r.from_status || ' -> ' || r.to_status);
    elsif v_actual <> 'refused (42501)' then
      v_strange := v_strange || (r.from_status || ' -> ' || r.to_status || ': ' || v_actual);
    end if;
  end loop;

  if v_total <> 42 then
    return 'TEST ERROR: ' || v_total || ' changes tried instead of 42';
  elsif cardinality(v_strange) > 0 then
    return 'UNEXPECTED: ' || array_to_string(v_strange, '; ');
  elsif cardinality(v_allowed) = 0 then
    return 'none';
  elsif cardinality(v_allowed) = 42 then
    return 'all 42';
  end if;
  return array_to_string(v_allowed, '; ');
end;
$$;


-- ---------------------------------------------------------------------
-- Tries to change each of the 6 content columns in each of the 6
-- statuses after Idea (36 changes) as the given user. Returns
-- 'all 36 refused', or the changes that were not refused with 42501.
-- ---------------------------------------------------------------------

create function pg_temp.locked_content(p_user uuid, p_grp text, p_other_area uuid)
returns text
language plpgsql
as $$
declare
  r         record;
  v_actual  text;
  v_total   int := 0;
  v_strange text[] := '{}';
begin
  for r in
    select c.id, c.status, s.change
    from test_cases c
    cross join (values
      ($s$title = 'New'$s$), ($s$problem = 'New'$s$), ($s$ai_tool = 'Gemini'$s$), ($s$ai_tool_other = 'New'$s$),
      ('hours_saved_per_week = 9'), (format('area_id = %L', p_other_area))
    ) as s (change)
    where c.grp = p_grp and c.status <> 'Idea'
    order by c.status, s.change
  loop
    v_total  := v_total + 1;
    v_actual := pg_temp.try_as('authenticated', p_user,
      format('update public.use_cases set %s where id = %L', r.change, r.id));
    if v_actual <> 'refused (42501)' then
      v_strange := v_strange || (r.status || ', ' || r.change || ': ' || v_actual);
    end if;
  end loop;

  if v_total <> 36 then
    return 'TEST ERROR: ' || v_total || ' changes tried instead of 36';
  elsif cardinality(v_strange) > 0 then
    return 'NOT REFUSED: ' || array_to_string(v_strange, '; ');
  end if;
  return 'all 36 refused';
end;
$$;


do $$
declare
  v_employee  uuid := gen_random_uuid();
  v_manager   uuid := gen_random_uuid();
  v_manager2  uuid := gen_random_uuid();   -- also responsible for department A
  v_reviewer  uuid := gen_random_uuid();
  v_admin     uuid := gen_random_uuid();
  v_faker     uuid := gen_random_uuid();   -- signs up with role 'admin' in the metadata
  v_dept_a    uuid := gen_random_uuid();
  v_dept_b    uuid := gen_random_uuid();
  v_area_a1   uuid := gen_random_uuid();
  v_area_a2   uuid := gen_random_uuid();
  v_area_b1   uuid := gen_random_uuid();
  v_idea_a1   uuid;
  v_idea_b1   uuid;
  v_mgr_own_a uuid;                        -- the manager's own use case, area A1
  v_rev_own_a uuid;                        -- the reviewer's own use case, area A1
  v_approved  uuid;                        -- employee, area A1, Manager approved
  v_in_use    uuid;                        -- employee, area A1, In use
  v_mgr_own_b uuid := gen_random_uuid();   -- the manager's own use case, area B1
  v_total     text;
  u           record;
  v_refused   constant text := 'refused (42501)';
  v_three     constant text := 'Idea -> Manager approved; Idea -> Rejected; Manager approved -> Rejected';
begin
  -- -------------------------------------------------------------------
  -- Setup (as postgres, undone by ROLLBACK)
  -- -------------------------------------------------------------------
  insert into public.departments (id, code, name_en, name_mk) values
    (v_dept_a, 'test-dept-a', 'Test A', 'Test A'),
    (v_dept_b, 'test-dept-b', 'Test B', 'Test B');

  insert into public.areas (id, code, name_en, name_mk, department_id) values
    (v_area_a1, 'test-area-a1', 'Test A1', 'Test A1', v_dept_a),
    (v_area_a2, 'test-area-a2', 'Test A2', 'Test A2', v_dept_a),
    (v_area_b1, 'test-area-b1', 'Test B1', 'Test B1', v_dept_b);

  -- The sign-up trigger creates the profiles. These users have no
  -- password and cannot log in.
  insert into auth.users (id, aud, role, email, raw_user_meta_data)
  select x.id, 'authenticated', 'authenticated', x.id || '@wurth.com.mk',
         jsonb_build_object('full_name', x.name, 'area_id', v_area_a1, 'role', x.fake_role)
  from (values
    (v_employee, 'Test employee', null),
    (v_manager,  'Test manager',  null),
    (v_manager2, 'Test manager 2', null),
    (v_reviewer, 'Test reviewer', null),
    (v_admin,    'Test admin',    null),
    (v_faker,    'Test faker',    'admin')
  ) as x (id, name, fake_role);

  insert into test_results (test, expected, actual)
  select 'A1 Sign-up always gives role employee, even when the metadata asks for admin; the area is saved',
         '6 employees, 6 with area',
         count(*) filter (where role = 'employee') || ' employees, '
           || count(*) filter (where area_id = v_area_a1) || ' with area'
  from public.profiles
  where id in (v_employee, v_manager, v_manager2, v_reviewer, v_admin, v_faker);

  update public.profiles set role = 'manager'  where id in (v_manager, v_manager2);
  update public.profiles set role = 'reviewer' where id = v_reviewer;
  update public.profiles set role = 'admin'    where id = v_admin;

  insert into public.manager_departments (manager_id, department_id) values (v_manager, v_dept_a), (v_manager2, v_dept_a);

  insert into test_cases (grp, status)
  select g.grp, s.status
  from (values ('A1'), ('A2'), ('B1'), ('manager'), ('reviewer'), ('admin')) as g (grp)
  cross join (values ('Idea'), ('Manager approved'), ('Committee approved'),
                     ('In development'), ('Testing'), ('In use'), ('Rejected')) as s (status);

  insert into public.use_cases (id, user_id, title, problem, ai_tool, area_id, status)
  select c.id,
         case c.grp when 'manager' then v_manager when 'reviewer' then v_reviewer when 'admin' then v_admin else v_employee end,
         'Status test', 'Temporary row for the status test', 'Claude',
         case c.grp when 'A2' then v_area_a2 when 'B1' then v_area_b1 else v_area_a1 end,
         c.status
  from test_cases c;

  insert into public.use_cases (id, user_id, title, problem, ai_tool, area_id) values
    (v_mgr_own_b, v_manager, 'Status test', 'Own use case of the manager', 'Claude', v_area_b1);

  select id into v_idea_a1 from test_cases where grp = 'A1' and status = 'Idea';
  select id into v_approved  from test_cases where grp = 'A1' and status = 'Manager approved';
  select id into v_in_use    from test_cases where grp = 'A1' and status = 'In use';
  select id into v_mgr_own_a from test_cases where grp = 'manager'  and status = 'Idea';
  select id into v_rev_own_a from test_cases where grp = 'reviewer' and status = 'Idea';
  select id into v_idea_b1 from test_cases where grp = 'B1' and status = 'Idea';


  -- -------------------------------------------------------------------
  -- B. Status: all 42 possible changes per user and group
  -- -------------------------------------------------------------------
  insert into test_results (test, expected, actual) values
    ('B1 Employee changes the status of the employee''s own use cases', 'none',
      pg_temp.allowed_changes(v_employee, 'A1')),
    ('B2 Manager, own department, area A1: only the three allowed changes', v_three,
      pg_temp.allowed_changes(v_manager, 'A1')),
    ('B3 Manager, own department, area A2: only the three allowed changes', v_three,
      pg_temp.allowed_changes(v_manager, 'A2')),
    ('B4 Manager, other department, area B1', 'none',
      pg_temp.allowed_changes(v_manager, 'B1')),
    ('B5 Reviewer, department A', 'all 42', pg_temp.allowed_changes(v_reviewer, 'A1')),
    ('B6 Reviewer, department B', 'all 42', pg_temp.allowed_changes(v_reviewer, 'B1')),
    ('B7 Admin, department A',    'all 42', pg_temp.allowed_changes(v_admin, 'A1')),
    ('B8 Admin, department B',    'all 42', pg_temp.allowed_changes(v_admin, 'B1'));

  insert into test_results (test, expected, actual) values
    ('B16 Manager, use cases of the manager', 'none', pg_temp.allowed_changes(v_manager, 'manager')),
    ('B17 Second manager of the same department, use cases of the first manager', 'none',
      pg_temp.allowed_changes(v_manager2, 'manager')),
    ('B18 Reviewer, use cases of a manager', 'all 42', pg_temp.allowed_changes(v_reviewer, 'manager')),
    ('B19 Admin, use cases of a manager',    'all 42', pg_temp.allowed_changes(v_admin, 'manager')),
    ('B20 Reviewer, use cases of the reviewer', 'all 42', pg_temp.allowed_changes(v_reviewer, 'reviewer')),
    ('B21 Admin, use cases of the admin',       'all 42', pg_temp.allowed_changes(v_admin, 'admin')),
    ('B22 Manager, use cases of a reviewer in the manager''s department', v_three,
      pg_temp.allowed_changes(v_manager, 'reviewer')),
    ('B23 Second manager, use cases of an employee: the three allowed changes', v_three,
      pg_temp.allowed_changes(v_manager2, 'A1'));

  perform pg_temp.run_test('B9 Manager sets In development', 'authenticated', v_manager,
    format($q$update public.use_cases set status = 'In development' where id = %L$q$, v_idea_a1), v_refused);

  perform pg_temp.run_test('B10 Manager moves Manager approved back to Idea', 'authenticated', v_manager,
    format($q$update public.use_cases set status = 'Idea' where id = %L$q$,
      (select id from test_cases where grp = 'A1' and status = 'Manager approved')), v_refused);

  perform pg_temp.run_test('B11 Admin sets a status that is not in the list', 'authenticated', v_admin,
    format($q$update public.use_cases set status = 'Paused' where id = %L$q$, v_idea_a1), 'refused (23514)');

  perform pg_temp.run_test('B12 Employee adds a use case: the status is Idea', 'authenticated', v_employee,
    format($q$with i as (insert into public.use_cases (title, problem, ai_tool, area_id)
                         values ('Status test', 'Temporary', 'Claude', %L) returning status)
              select status from i$q$, v_area_a1), 'Idea');

  perform pg_temp.run_test('B13 Employee adds a use case with status Manager approved', 'authenticated', v_employee,
    format($q$insert into public.use_cases (title, problem, ai_tool, area_id, status)
              values ('Status test', 'Temporary', 'Claude', %L, 'Manager approved')$q$, v_area_a1), v_refused);

  perform pg_temp.run_test('B14 Admin adds a use case with status In use', 'authenticated', v_admin,
    format($q$insert into public.use_cases (title, problem, ai_tool, area_id, status)
              values ('Status test', 'Temporary', 'Claude', %L, 'In use')$q$, v_area_a1), v_refused);

  perform pg_temp.run_test('B15 Visitor changes a status', 'anon', null,
    format($q$update public.use_cases set status = 'In use' where id = %L$q$, v_idea_a1), v_refused);


  -- -------------------------------------------------------------------
  -- C. manager_comment: the same people and departments as the status
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('C1 Employee writes a manager comment on the employee''s own use case', 'authenticated', v_employee,
    format($q$update public.use_cases set manager_comment = 'Test' where id = %L$q$, v_idea_a1), v_refused);

  perform pg_temp.run_test('C2 Manager writes a comment in the manager''s own department', 'authenticated', v_manager,
    format($q$update public.use_cases set manager_comment = 'Test' where id = %L$q$, v_idea_a1), '1 row(s)');

  perform pg_temp.run_test('C3 Manager writes a comment in the other department', 'authenticated', v_manager,
    format($q$update public.use_cases set manager_comment = 'Test' where id = %L$q$, v_idea_b1), v_refused);

  perform pg_temp.run_test('C4 Manager saves the status and the comment together', 'authenticated', v_manager,
    format($q$update public.use_cases set status = 'Manager approved', manager_comment = 'Test' where id = %L$q$, v_idea_a1), '1 row(s)');

  perform pg_temp.run_test('C5 Reviewer writes a comment in department B', 'authenticated', v_reviewer,
    format($q$update public.use_cases set manager_comment = 'Test' where id = %L$q$, v_idea_b1), '1 row(s)');

  perform pg_temp.run_test('C6 Admin writes a comment in department B', 'authenticated', v_admin,
    format($q$update public.use_cases set manager_comment = 'Test' where id = %L$q$, v_idea_b1), '1 row(s)');

  perform pg_temp.run_test('C7 Manager writes a comment on the manager''s own use case', 'authenticated', v_manager,
    format($q$update public.use_cases set manager_comment = 'Test' where id = %L$q$, v_mgr_own_a), v_refused);

  perform pg_temp.run_test('C8 Second manager writes a comment on the use case of the first manager', 'authenticated', v_manager2,
    format($q$update public.use_cases set manager_comment = 'Test' where id = %L$q$, v_mgr_own_a), v_refused);

  perform pg_temp.run_test('C9 Reviewer writes a comment on the use case of a manager', 'authenticated', v_reviewer,
    format($q$update public.use_cases set manager_comment = 'Test' where id = %L$q$, v_mgr_own_a), '1 row(s)');


  -- -------------------------------------------------------------------
  -- D. Content: only the author, only while the status is Idea
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('D1 Employee changes all content columns of the employee''s own use case', 'authenticated', v_employee,
    format($q$update public.use_cases set title = 'New', problem = 'New', ai_tool = 'Other', ai_tool_other = 'New',
              area_id = %L, hours_saved_per_week = 9 where id = %L$q$, v_area_b1, v_idea_a1), '1 row(s)');

  for u in
    select * from (values (2, 'Manager', v_manager), (3, 'Reviewer', v_reviewer), (4, 'Admin', v_admin)) as x (n, name, id)
  loop
    perform pg_temp.run_test(format('D%s.1 %s changes the title of someone else''s use case', u.n, u.name), 'authenticated', u.id,
      format($q$update public.use_cases set title = 'New' where id = %L$q$, v_idea_a1), v_refused);
    perform pg_temp.run_test(format('D%s.2 %s changes the problem of someone else''s use case', u.n, u.name), 'authenticated', u.id,
      format($q$update public.use_cases set problem = 'New' where id = %L$q$, v_idea_a1), v_refused);
    perform pg_temp.run_test(format('D%s.3 %s changes the AI tool of someone else''s use case', u.n, u.name), 'authenticated', u.id,
      format($q$update public.use_cases set ai_tool = 'Gemini' where id = %L$q$, v_idea_a1), v_refused);
    perform pg_temp.run_test(format('D%s.4 %s changes ai_tool_other of someone else''s use case', u.n, u.name), 'authenticated', u.id,
      format($q$update public.use_cases set ai_tool_other = 'New' where id = %L$q$, v_idea_a1), v_refused);
    perform pg_temp.run_test(format('D%s.5 %s changes the area of someone else''s use case', u.n, u.name), 'authenticated', u.id,
      format($q$update public.use_cases set area_id = %L where id = %L$q$, v_area_a2, v_idea_a1), v_refused);
    perform pg_temp.run_test(format('D%s.6 %s changes the hours of someone else''s use case', u.n, u.name), 'authenticated', u.id,
      format($q$update public.use_cases set hours_saved_per_week = 9 where id = %L$q$, v_idea_a1), v_refused);
  end loop;

  perform pg_temp.run_test('D5 Manager changes the content of the manager''s own use case', 'authenticated', v_manager,
    format($q$update public.use_cases set title = 'New' where id = %L$q$, v_mgr_own_a), '1 row(s)');

  perform pg_temp.run_test('D6 Reviewer changes the content and the status of the reviewer''s own use case together', 'authenticated', v_reviewer,
    format($q$update public.use_cases set title = 'New', status = 'Manager approved' where id = %L$q$, v_rev_own_a), v_refused);

  perform pg_temp.run_test('D7 Manager moves an own use case into department A and approves it in one step', 'authenticated', v_manager,
    format($q$update public.use_cases set area_id = %L, status = 'Manager approved' where id = %L$q$, v_area_a1, v_mgr_own_b), v_refused);

  perform pg_temp.run_test('D8 Admin gives a use case to another author', 'authenticated', v_admin,
    format('update public.use_cases set user_id = %L where id = %L', v_admin, v_idea_a1), v_refused);

  insert into test_results (test, expected, actual) values
    ('D9 Employee changes the content of own use cases after the status Idea', 'all 36 refused',
      pg_temp.locked_content(v_employee, 'A1', v_area_a2)),
    ('D10 Manager changes the content of own use cases after the status Idea', 'all 36 refused',
      pg_temp.locked_content(v_manager, 'manager', v_area_a2)),
    ('D11 Reviewer changes the content of own use cases after the status Idea', 'all 36 refused',
      pg_temp.locked_content(v_reviewer, 'reviewer', v_area_a2)),
    ('D12 Admin changes the content of own use cases after the status Idea', 'all 36 refused',
      pg_temp.locked_content(v_admin, 'admin', v_area_a2));

  for u in
    select * from (values (13, 'Reviewer', v_reviewer), (14, 'Admin', v_admin)) as x (n, name, id)
  loop
    perform pg_temp.run_test(format('D%s %s sets In use back to Idea; then the author can change the content', u.n, u.name), 'authenticated', u.id,
      format($q$do $x$
        begin
          update public.use_cases set status = 'Idea' where id = %1$L;
          if not found then raise exception 'status not changed'; end if;
          perform set_config('request.jwt.claims', json_build_object('sub', %2$L, 'role', 'authenticated')::text, true);
          update public.use_cases set title = 'New' where id = %1$L;
          if not found then raise exception 'title not changed'; end if;
        end $x$ $q$, v_in_use, v_employee), 'done');
  end loop;

  perform pg_temp.run_test('D15 Author adds a comment after the content is locked', 'authenticated', v_employee,
    format($q$insert into public.use_case_comments (use_case_id, body) values (%L, 'New information')$q$, v_in_use), '1 row(s)');

  perform pg_temp.run_test('D16 Manager writes a manager comment after the content is locked', 'authenticated', v_manager,
    format($q$update public.use_cases set manager_comment = 'Test' where id = %L$q$, v_approved), '1 row(s)');

  for u in
    select * from (values (1, 'Employee', v_employee, v_idea_a1), (2, 'Manager', v_manager, v_idea_a1),
                          (3, 'Reviewer', v_reviewer, v_idea_a1), (4, 'Admin', v_admin, v_idea_a1),
                          (5, 'Reviewer (own use case)', v_reviewer, v_rev_own_a)) as x (n, name, id, case_id)
  loop
    perform pg_temp.run_test(format('D17.%s %s changes the id of a use case', u.n, u.name), 'authenticated', u.id,
      format('update public.use_cases set id = gen_random_uuid() where id = %L', u.case_id), v_refused);
  end loop;


  -- -------------------------------------------------------------------
  -- E. Nobody can change a role through the API
  -- -------------------------------------------------------------------
  for u in
    select * from (values (1, 'Employee', v_employee), (2, 'Manager', v_manager),
                          (3, 'Reviewer', v_reviewer), (4, 'Admin', v_admin)) as x (n, name, id)
  loop
    perform pg_temp.run_test(format('E%s.1 %s changes their own role', u.n, u.name), 'authenticated', u.id,
      format($q$update public.profiles set role = 'admin' where id = %L$q$, u.id), v_refused);
    perform pg_temp.run_test(format('E%s.2 %s changes the role of someone else', u.n, u.name), 'authenticated', u.id,
      format($q$update public.profiles set role = 'manager' where id = %L$q$, v_faker), v_refused);
  end loop;

  perform pg_temp.run_test('E5 Visitor changes a role', 'anon', null,
    format($q$update public.profiles set role = 'admin' where id = %L$q$, v_employee), v_refused);

  perform pg_temp.run_test('E6 Employee changes their own area', 'authenticated', v_employee,
    format('update public.profiles set area_id = %L where id = %L', v_area_b1, v_employee), '1 row(s)');


  -- -------------------------------------------------------------------
  -- F. manager_departments: who reads, and nobody writes
  -- -------------------------------------------------------------------
  -- Only a manager can get a department (migration 20261225000002), so the
  -- reviewer gets it while still a manager.
  update public.profiles set role = 'manager'  where id = v_reviewer;
  insert into public.manager_departments (manager_id, department_id) values (v_reviewer, v_dept_b);
  update public.profiles set role = 'reviewer' where id = v_reviewer;
  select count(*)::text into v_total from public.manager_departments;

  perform pg_temp.run_test('F1 Employee reads manager_departments: nothing', 'authenticated', v_employee,
    'select count(*) from public.manager_departments', '0');

  perform pg_temp.run_test('F2 Manager reads manager_departments: only the manager''s own row', 'authenticated', v_manager,
    format('select count(*) || '' row, own: '' || bool_and(manager_id = %L) from public.manager_departments', v_manager), '1 row, own: true');

  perform pg_temp.run_test('F3 Reviewer reads all rows', 'authenticated', v_reviewer,
    'select count(*) from public.manager_departments', v_total);

  perform pg_temp.run_test('F4 Admin reads all rows', 'authenticated', v_admin,
    'select count(*) from public.manager_departments', v_total);

  perform pg_temp.run_test('F5 Manager takes responsibility for department B', 'authenticated', v_manager,
    format('insert into public.manager_departments (manager_id, department_id) values (%L, %L)', v_manager, v_dept_b), v_refused);

  perform pg_temp.run_test('F6 Admin assigns a department through the API', 'authenticated', v_admin,
    format('insert into public.manager_departments (manager_id, department_id) values (%L, %L)', v_manager, v_dept_b), v_refused);

  perform pg_temp.run_test('F7 Admin deletes an assignment through the API', 'authenticated', v_admin,
    format('delete from public.manager_departments where manager_id = %L', v_manager), '1 row(s)');


  -- -------------------------------------------------------------------
  -- G. Helper functions and comments
  -- -------------------------------------------------------------------
  for u in
    select * from (values
      (1, 'Employee', v_employee, 'manager false, reviewer false, admin false, A1 false, B1 false'),
      (2, 'Manager',  v_manager,  'manager true, reviewer false, admin false, A1 true, B1 false'),
      (3, 'Reviewer', v_reviewer, 'manager true, reviewer true, admin false, A1 false, B1 true'),
      (4, 'Admin',    v_admin,    'manager true, reviewer true, admin true, A1 false, B1 false')
    ) as x (n, name, id, expected)
  loop
    perform pg_temp.run_test(format('G%s Helper functions for %s', u.n, u.name), 'authenticated', u.id,
      format($q$select 'manager ' || public.is_manager() || ', reviewer ' || public.is_reviewer() || ', admin ' || public.is_admin()
                || ', A1 ' || public.manages_area(%L) || ', B1 ' || public.manages_area(%L)$q$, v_area_a1, v_area_b1), u.expected);
  end loop;

  perform pg_temp.run_test('G5 Visitor calls is_manager',   'anon', null, 'select public.is_manager()',  v_refused);
  perform pg_temp.run_test('G6 Visitor calls is_reviewer',  'anon', null, 'select public.is_reviewer()', v_refused);
  perform pg_temp.run_test('G7 Visitor calls is_admin',     'anon', null, 'select public.is_admin()',    v_refused);
  perform pg_temp.run_test('G8 Visitor calls manages_area', 'anon', null,
    format('select public.manages_area(%L)', v_area_a1), v_refused);

  perform pg_temp.run_test('G9 Reviewer adds a comment; the role is saved with it', 'authenticated', v_reviewer,
    format($q$with i as (insert into public.use_case_comments (use_case_id, body) values (%L, 'Hello') returning author_role)
              select author_role from i$q$, v_idea_a1), 'reviewer');

  perform pg_temp.run_test('G10 Admin adds a comment; the role is saved with it', 'authenticated', v_admin,
    format($q$with i as (insert into public.use_case_comments (use_case_id, body) values (%L, 'Hello') returning author_role)
              select author_role from i$q$, v_idea_a1), 'admin');


  -- -------------------------------------------------------------------
  -- H. A leftover row in manager_departments gives no rights to someone
  --    who is not a manager any more
  -- -------------------------------------------------------------------
  update public.profiles set role = 'employee' where id = v_manager;

  perform pg_temp.run_test('H1 Former manager (now employee) approves an own use case in department A', 'authenticated', v_manager,
    format($q$update public.use_cases set status = 'Manager approved' where id = %L$q$, v_mgr_own_a), v_refused);

  -- The policies hide other people's use cases from an employee, so the
  -- update finds nothing to change instead of giving an error.
  perform pg_temp.run_test('H2 Former manager approves someone else''s use case in department A', 'authenticated', v_manager,
    format($q$update public.use_cases set status = 'Manager approved' where id = %L$q$, v_idea_a1), '0 row(s)');
end;
$$;


-- ---------------------------------------------------------------------
-- The result table. It must be the last SELECT before ROLLBACK.
-- ---------------------------------------------------------------------

select test, expected, actual, result
from (
  select
    0 as test_no,
    'SUMMARY' as test,
    count(*) || ' of ' || count(*) || ' passed' as expected,
    count(*) filter (where actual = expected) || ' of ' || count(*) || ' passed' as actual,
    case when bool_and(actual is not distinct from expected) then 'PASS' else 'FAIL' end as result
  from test_results
  union all
  select
    test_no,
    test,
    expected,
    actual,
    case when actual is not distinct from expected then 'PASS' else 'FAIL' end
  from test_results
) r
order by (test_no = 0) desc, (result = 'FAIL') desc, test_no;

rollback;
