-- =====================================================================
-- AI Hub: security tests for assigning managers to departments, the new
-- name of the area IT and the AI tool Würth GPT
-- Run the whole file in Supabase -> SQL Editor, as postgres, after
-- migration 20261225000002_manager_assignment.sql.
--
-- Nothing is saved: everything runs in one transaction that ends with
-- ROLLBACK, and every single test is also undone right after it runs.
-- The fake users, departments and areas are created here.
--
-- Fake data:
--   department A  area A1   the manager is responsible for it
--   department B  area B1   the second manager is responsible for it
--   users: employee, manager, second manager, reviewer, admin,
--          second admin
--
-- Result: one table. The first row is the summary, then any FAIL rows,
-- then the rest; every row must say PASS.
-- '1 row(s)' = done. '0 row(s)' = not allowed: row level security hides
-- the row, so the delete finds nothing and gives no error.
-- 'refused (42501)' = no permission. 'refused (23514)' = the user is not
-- a manager, or the value is not allowed. 'refused (23505)' = the row is
-- already there.
-- =====================================================================

begin;

create temp table test_results (
  test_no  int generated always as identity,
  test     text,
  expected text,
  actual   text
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


do $$
declare
  v_employee  uuid := gen_random_uuid();
  v_manager   uuid := gen_random_uuid();
  v_manager2  uuid := gen_random_uuid();
  v_reviewer  uuid := gen_random_uuid();
  v_admin     uuid := gen_random_uuid();
  v_admin2    uuid := gen_random_uuid();
  v_dept_a    uuid := gen_random_uuid();
  v_dept_b    uuid := gen_random_uuid();
  v_area_a1   uuid := gen_random_uuid();
  v_area_b1   uuid := gen_random_uuid();
  v_idea_b1   uuid := gen_random_uuid();   -- employee, area B1, Idea
  v_total     text;
  v_assign    constant text := 'insert into public.manager_departments (manager_id, department_id, assigned_by) values (%L, %L, %L)';
  v_remove    constant text := 'delete from public.manager_departments where manager_id = %L and department_id = %L';
  v_new_case  constant text := $q$insert into public.use_cases (title, problem, ai_tool, ai_tool_other, area_id) values ('Tool test', 'Temporary row', %L, %L, %L)$q$;
  v_refused   constant text := 'refused (42501)';
  v_invalid   constant text := 'refused (23514)';
  v_ok        constant text := '1 row(s)';
  r           record;
begin
  -- -------------------------------------------------------------------
  -- Setup (as postgres, undone by ROLLBACK)
  -- -------------------------------------------------------------------
  insert into public.departments (id, code, name_en, name_mk) values
    (v_dept_a, 'test-dept-a', 'Test A', 'Test A'),
    (v_dept_b, 'test-dept-b', 'Test B', 'Test B');

  insert into public.areas (id, code, name_en, name_mk, department_id) values
    (v_area_a1, 'test-area-a1', 'Test A1', 'Test A1', v_dept_a),
    (v_area_b1, 'test-area-b1', 'Test B1', 'Test B1', v_dept_b);

  -- The sign-up trigger creates the profiles. These users have no
  -- password and cannot log in.
  insert into auth.users (id, aud, role, email, raw_user_meta_data)
  select x.id, 'authenticated', 'authenticated', x.id || '@wurth.com.mk',
         jsonb_build_object('full_name', x.name, 'area_id', v_area_a1)
  from (values
    (v_employee, 'Test employee'),
    (v_manager,  'Test manager'),
    (v_manager2, 'Test manager 2'),
    (v_reviewer, 'Test reviewer'),
    (v_admin,    'Test admin'),
    (v_admin2,   'Test admin 2')
  ) as x (id, name);

  update public.profiles set role = 'manager'  where id in (v_manager, v_manager2);
  update public.profiles set role = 'reviewer' where id = v_reviewer;
  update public.profiles set role = 'admin'    where id in (v_admin, v_admin2);

  insert into public.manager_departments (manager_id, department_id, assigned_by) values
    (v_manager,  v_dept_a, v_admin),
    (v_manager2, v_dept_b, v_admin);

  insert into public.use_cases (id, user_id, title, problem, ai_tool, area_id) values
    (v_idea_b1, v_employee, 'Assignment test', 'Temporary row', 'Claude', v_area_b1);

  select count(*)::text into v_total from public.manager_departments;


  -- -------------------------------------------------------------------
  -- A. Admin
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('A1 Admin assigns department B to the manager', 'authenticated', v_admin,
    format(v_assign, v_manager, v_dept_b, v_admin), v_ok);
  perform pg_temp.run_test('A2 Admin removes department A from the manager', 'authenticated', v_admin,
    format(v_remove, v_manager, v_dept_a), v_ok);
  perform pg_temp.run_test('A3 Admin removes an assignment made by another admin', 'authenticated', v_admin2,
    format(v_remove, v_manager, v_dept_a), v_ok);
  perform pg_temp.run_test('A4 Admin assigns in the name of another admin', 'authenticated', v_admin,
    format(v_assign, v_manager, v_dept_b, v_admin2), v_refused);
  perform pg_temp.run_test('A5 Admin assigns without assigned_by', 'authenticated', v_admin,
    format(v_assign, v_manager, v_dept_b, null), v_refused);
  perform pg_temp.run_test('A6 Admin assigns the same department to the same manager again', 'authenticated', v_admin,
    format(v_assign, v_manager, v_dept_a, v_admin), 'refused (23505)');
  perform pg_temp.run_test('A7 Admin changes an existing assignment (only add and delete are possible)', 'authenticated', v_admin,
    format('update public.manager_departments set department_id = %L where manager_id = %L', v_dept_b, v_manager), v_refused);
  perform pg_temp.run_test('A8 Admin reads the name and role of the managers (the list on the page)', 'authenticated', v_admin,
    format($q$select string_agg(full_name || ' ' || role, ', ' order by full_name) from public.profiles where id in (%L, %L)$q$, v_manager, v_manager2),
    'Test manager manager, Test manager 2 manager');


  -- -------------------------------------------------------------------
  -- B. Everyone else: no insert and no delete
  --    An employee gets 23514 and not 42501: the trigger runs before the
  --    policy, and an employee may not see the profile of the manager.
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('B1 Manager takes department B', 'authenticated', v_manager,
    format(v_assign, v_manager, v_dept_b, v_manager), v_refused);
  perform pg_temp.run_test('B2 Manager assigns in the name of an admin', 'authenticated', v_manager,
    format(v_assign, v_manager, v_dept_b, v_admin), v_refused);
  perform pg_temp.run_test('B3 Reviewer assigns a department', 'authenticated', v_reviewer,
    format(v_assign, v_manager, v_dept_b, v_reviewer), v_refused);
  perform pg_temp.run_test('B4 Employee assigns a department to the manager', 'authenticated', v_employee,
    format(v_assign, v_manager, v_dept_b, v_employee), v_invalid);
  perform pg_temp.run_test('B5 Employee takes a department', 'authenticated', v_employee,
    format(v_assign, v_employee, v_dept_b, v_employee), v_invalid);
  perform pg_temp.run_test('B6 Visitor assigns a department', 'anon', null,
    format(v_assign, v_manager, v_dept_b, null), v_refused);

  perform pg_temp.run_test('B7 Manager deletes the own assignment', 'authenticated', v_manager,
    format(v_remove, v_manager, v_dept_a), '0 row(s)');
  perform pg_temp.run_test('B8 Manager deletes the assignment of another manager', 'authenticated', v_manager,
    format(v_remove, v_manager2, v_dept_b), '0 row(s)');
  perform pg_temp.run_test('B9 Reviewer deletes an assignment', 'authenticated', v_reviewer,
    format(v_remove, v_manager, v_dept_a), '0 row(s)');
  perform pg_temp.run_test('B10 Employee deletes an assignment', 'authenticated', v_employee,
    format(v_remove, v_manager, v_dept_a), '0 row(s)');
  perform pg_temp.run_test('B11 Visitor deletes an assignment', 'anon', null,
    format(v_remove, v_manager, v_dept_a), v_refused);


  -- -------------------------------------------------------------------
  -- C. The user who gets the department must be a manager
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('C1 Admin assigns a department to an employee', 'authenticated', v_admin,
    format(v_assign, v_employee, v_dept_a, v_admin), v_invalid);
  perform pg_temp.run_test('C2 Admin assigns a department to a reviewer', 'authenticated', v_admin,
    format(v_assign, v_reviewer, v_dept_a, v_admin), v_invalid);
  perform pg_temp.run_test('C3 Admin takes a department', 'authenticated', v_admin,
    format(v_assign, v_admin, v_dept_a, v_admin), v_invalid);
  perform pg_temp.run_test('C4 Admin assigns a department to a user who does not exist', 'authenticated', v_admin,
    format(v_assign, gen_random_uuid(), v_dept_a, v_admin), v_invalid);
  perform pg_temp.run_test('C5 The same rule in the SQL Editor (postgres)', current_user::text, null,
    format(v_assign, v_employee, v_dept_a, v_admin), v_invalid);

  insert into test_results (test, expected, actual)
  select 'C6 No execute right on the trigger function for ' || x.name, 'false',
         has_function_privilege(x.name, 'public.require_manager_role()', 'execute')::text
  from (values ('anon'), ('authenticated')) as x (name);


  -- -------------------------------------------------------------------
  -- D. Reading did not change
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('D1 Manager reads only the own row', 'authenticated', v_manager,
    format($q$select count(*) || ' row, own: ' || bool_and(manager_id = %L) from public.manager_departments$q$, v_manager), '1 row, own: true');
  perform pg_temp.run_test('D2 Reviewer reads all rows', 'authenticated', v_reviewer,
    'select count(*) from public.manager_departments', v_total);
  perform pg_temp.run_test('D3 Admin reads all rows', 'authenticated', v_admin,
    'select count(*) from public.manager_departments', v_total);
  perform pg_temp.run_test('D4 Employee reads nothing', 'authenticated', v_employee,
    'select count(*) from public.manager_departments', '0');
  perform pg_temp.run_test('D5 Visitor reads the table', 'anon', null,
    'select count(*) from public.manager_departments', v_refused);


  -- -------------------------------------------------------------------
  -- E. An assignment gives the manager the right to review, and removing
  --    it takes the right away
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('E1 Manager approves in department B before the assignment', 'authenticated', v_manager,
    format($q$update public.use_cases set status = 'Manager approved' where id = %L$q$, v_idea_b1), v_refused);
  insert into public.manager_departments (manager_id, department_id, assigned_by) values (v_manager, v_dept_b, v_admin);
  perform pg_temp.run_test('E2 Manager approves in department B after the assignment', 'authenticated', v_manager,
    format($q$update public.use_cases set status = 'Manager approved' where id = %L$q$, v_idea_b1), v_ok);
  delete from public.manager_departments where manager_id = v_manager and department_id = v_dept_b;
  perform pg_temp.run_test('E3 Manager approves in department B after the assignment is removed', 'authenticated', v_manager,
    format($q$update public.use_cases set status = 'Manager approved' where id = %L$q$, v_idea_b1), v_refused);


  -- -------------------------------------------------------------------
  -- F. The new name of the area IT
  -- -------------------------------------------------------------------
  insert into test_results (test, expected, actual)
  select 'F1 Area with code it: names and department', 'IT and Development / ИТ и развој / digital',
         (select a.name_en || ' / ' || a.name_mk || ' / ' || d.code
          from public.areas a join public.departments d on d.id = a.department_id
          where a.code = 'it');


  -- -------------------------------------------------------------------
  -- G. AI tools
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('G1 Employee adds a use case with Würth GPT', 'authenticated', v_employee,
    format(v_new_case, 'Würth GPT', null, v_area_a1), v_ok);
  perform pg_temp.run_test('G2 Employee changes the tool of an own Idea to Würth GPT', 'authenticated', v_employee,
    format($q$update public.use_cases set ai_tool = 'Würth GPT' where id = %L$q$, v_idea_b1), v_ok);
  perform pg_temp.run_test('G3 Unknown tool: Foo', 'authenticated', v_employee,
    format(v_new_case, 'Foo', null, v_area_a1), v_invalid);
  perform pg_temp.run_test('G4 Wrong spelling: Wurth GPT', 'authenticated', v_employee,
    format(v_new_case, 'Wurth GPT', null, v_area_a1), v_invalid);
  perform pg_temp.run_test('G5 Würth GPT together with ai_tool_other', 'authenticated', v_employee,
    format(v_new_case, 'Würth GPT', 'Something', v_area_a1), v_invalid);
  perform pg_temp.run_test('G6 Other without a name', 'authenticated', v_employee,
    format(v_new_case, 'Other', null, v_area_a1), v_invalid);

  for r in select * from (values ('ChatGPT', null), ('Claude', null), ('Copilot', null), ('Gemini', null), ('Other', 'DeepL')) as x (tool, other) loop
    perform pg_temp.run_test('G7 Still allowed: ' || r.tool, 'authenticated', v_employee,
      format(v_new_case, r.tool, r.other, v_area_a1), v_ok);
  end loop;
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
