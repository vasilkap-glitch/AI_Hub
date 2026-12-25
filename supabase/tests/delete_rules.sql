-- =====================================================================
-- AI Hub: security tests for deleting a use case
-- Run the whole file in Supabase -> SQL Editor, as postgres, after
-- migration 20261225000003_soft_delete.sql.
--
-- "Delete" is an update that marks the use case (deleted_at), as in the
-- app. Who may do it did not change with soft delete. Section H checks
-- that a real DELETE is not possible. The other rules of soft delete
-- (restore, who sees it, comments) are in soft_delete.sql.
--
-- Nothing is saved: everything runs in one transaction that ends with
-- ROLLBACK, and every single test is also undone right after it runs.
-- The fake users, departments, areas and use cases are created here, so
-- the file does not need any existing data and does not touch it.
--
-- Fake data:
--   department A  area A1   the manager is responsible for it
--   department B  area B1   nobody is responsible for it
--   users: employee, second employee, manager, second manager, reviewer,
--          admin
--   use cases, one in each of the 7 statuses per group:
--     'A1', 'B1'                       of the employee, in that area
--     'employee2', 'manager', 'manager2'   of that user, in area A1
--     'reviewer', 'admin'              of that user, in area B1
--
-- Result: one table. The first row is the summary, then any FAIL rows,
-- then the rest; every row must say PASS.
-- '1 row(s)' = deleted. '0 row(s)' = not allowed: the user does not see
-- the row, so nothing happens and there is no error.
-- 'refused (42501)' = not allowed: the user sees the row, but the
-- trigger refuses, or there is no permission on the table at all.
-- =====================================================================

begin;

create temp table test_results (
  test_no  int generated always as identity,
  test     text,
  expected text,
  actual   text
) on commit drop;

create temp table test_cases (
  grp     text,
  status  text,
  step    int,      -- 1 to 7, the order of the statuses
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
-- Deletes each of the 7 use cases of a group as the given user: 7 tests.
--   p_allowed: 'Idea' = only the use case with status Idea may be
--              deleted, 'all' = every one, 'none' = not one
--   p_denied:  what happens with the others: 'refused (42501)' when the
--              user sees them, '0 row(s)' when not
-- ---------------------------------------------------------------------

create function pg_temp.run_group(p_no text, p_who text, p_user uuid, p_grp text, p_allowed text, p_denied text default 'refused (42501)')
returns void
language plpgsql
as $$
declare
  r record;
begin
  for r in select * from test_cases where grp = p_grp order by step loop
    perform pg_temp.run_test(
      format('%s.%s %s, status %s', p_no, r.step, p_who, r.status),
      'authenticated', p_user,
      format('update public.use_cases set deleted_at = now() where id = %L', r.id),
      case when p_allowed = 'all' or (p_allowed = 'Idea' and r.status = 'Idea')
           then '1 row(s)' else p_denied end);
  end loop;
end;
$$;


do $$
declare
  v_employee  uuid := gen_random_uuid();
  v_employee2 uuid := gen_random_uuid();
  v_manager   uuid := gen_random_uuid();
  v_manager2  uuid := gen_random_uuid();
  v_reviewer  uuid := gen_random_uuid();
  v_admin     uuid := gen_random_uuid();
  v_dept_a    uuid := gen_random_uuid();
  v_dept_b    uuid := gen_random_uuid();
  v_area_a1   uuid := gen_random_uuid();
  v_area_b1   uuid := gen_random_uuid();
  v_idea_a1   uuid;                        -- employee, area A1, Idea
  v_in_use_b1 uuid;                        -- employee, area B1, In use
  u           record;
  v_refused   constant text := 'refused (42501)';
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
    (v_employee,  'Test employee'),
    (v_employee2, 'Test employee 2'),
    (v_manager,   'Test manager'),
    (v_manager2,  'Test manager 2'),
    (v_reviewer,  'Test reviewer'),
    (v_admin,     'Test admin')
  ) as x (id, name);

  update public.profiles set role = 'manager'  where id in (v_manager, v_manager2);
  update public.profiles set role = 'reviewer' where id = v_reviewer;
  update public.profiles set role = 'admin'    where id = v_admin;

  insert into public.manager_departments (manager_id, department_id) values (v_manager, v_dept_a);

  insert into test_cases (grp, status, step)
  select g.grp, s.status, s.step
  from (values ('A1'), ('B1'), ('employee2'), ('manager'), ('manager2'), ('reviewer'), ('admin')) as g (grp)
  cross join (values (1, 'Idea'), (2, 'Manager approved'), (3, 'Committee approved'),
                     (4, 'In development'), (5, 'Testing'), (6, 'In use'), (7, 'Rejected')) as s (step, status);

  insert into public.use_cases (id, user_id, title, problem, ai_tool, area_id, status)
  select c.id,
         case c.grp when 'employee2' then v_employee2 when 'manager' then v_manager when 'manager2' then v_manager2
                    when 'reviewer' then v_reviewer when 'admin' then v_admin else v_employee end,
         'Delete test', 'Temporary row for the delete test', 'Claude',
         case when c.grp in ('B1', 'reviewer', 'admin') then v_area_b1 else v_area_a1 end,
         c.status
  from test_cases c;

  select id into v_idea_a1   from test_cases where grp = 'A1' and status = 'Idea';
  select id into v_in_use_b1 from test_cases where grp = 'B1' and status = 'In use';

  -- Two comments under each of the two use cases of section F
  insert into public.use_case_comments (use_case_id, author_id, author_name, author_role, body)
  select c.id, a.id, a.name, a.role, 'Temporary comment'
  from (values (v_idea_a1), (v_in_use_b1)) as c (id)
  cross join (values (v_employee, 'Test employee', 'employee'), (v_reviewer, 'Test reviewer', 'reviewer')) as a (id, name, role);


  -- -------------------------------------------------------------------
  -- A. Employee
  -- -------------------------------------------------------------------
  perform pg_temp.run_group('A1', 'Employee deletes an own use case', v_employee, 'A1', 'Idea');
  perform pg_temp.run_group('A2', 'Employee deletes a use case of another employee', v_employee, 'employee2', 'none', '0 row(s)');

  perform pg_temp.run_test('A3 Employee deletes every Idea at once: only the two own Ideas go', 'authenticated', v_employee,
    $q$update public.use_cases set deleted_at = now() where title = 'Delete test' and status = 'Idea'$q$, '2 row(s)');


  -- -------------------------------------------------------------------
  -- B. Manager, someone else's use cases: never
  -- -------------------------------------------------------------------
  perform pg_temp.run_group('B1', 'Manager deletes a use case of an employee in the manager''s own department', v_manager, 'A1', 'none');
  perform pg_temp.run_group('B2', 'Manager deletes a use case of an employee in another department', v_manager, 'B1', 'none');
  perform pg_temp.run_group('B3', 'Manager deletes a use case of another manager', v_manager, 'manager2', 'none');


  -- -------------------------------------------------------------------
  -- C. Manager, own use cases: only Idea
  -- -------------------------------------------------------------------
  perform pg_temp.run_group('C1', 'Manager deletes an own use case', v_manager, 'manager', 'Idea');


  -- -------------------------------------------------------------------
  -- D. Reviewer and admin: everything. Nobody is assigned to department B.
  -- -------------------------------------------------------------------
  perform pg_temp.run_group('D1', 'Reviewer deletes a use case of an employee in department B', v_reviewer, 'B1', 'all');
  perform pg_temp.run_group('D2', 'Reviewer deletes an own use case', v_reviewer, 'reviewer', 'all');
  perform pg_temp.run_group('D3', 'Reviewer deletes a use case of a manager', v_reviewer, 'manager', 'all');
  perform pg_temp.run_group('D4', 'Admin deletes a use case of an employee in department B', v_admin, 'B1', 'all');
  perform pg_temp.run_group('D5', 'Admin deletes an own use case', v_admin, 'admin', 'all');
  perform pg_temp.run_group('D6', 'Admin deletes a use case of a manager', v_admin, 'manager', 'all');


  -- -------------------------------------------------------------------
  -- E. Visitor: nothing
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('E1 Visitor deletes a use case with status Idea', 'anon', null,
    format('update public.use_cases set deleted_at = now() where id = %L', v_idea_a1), v_refused);

  perform pg_temp.run_test('E2 Visitor deletes a use case with status In use', 'anon', null,
    format('update public.use_cases set deleted_at = now() where id = %L', v_in_use_b1), v_refused);

  -- E1 is also refused when only the right to read is missing, so the
  -- right to change rows is checked separately.
  insert into test_results (test, expected, actual) values
    ('E3 Visitors have no update right on the table', 'false',
      has_table_privilege('anon', 'public.use_cases', 'update')::text);


  -- -------------------------------------------------------------------
  -- F. The comments stay with the deleted use case.
  --    They are counted as postgres (role none), because after the delete
  --    the policies hide them from the author.
  -- -------------------------------------------------------------------
  for u in
    select * from (values (1, 'Author deletes an own Idea', v_employee, v_idea_a1),
                          (2, 'Reviewer deletes a use case In use', v_reviewer, v_in_use_b1)) as x (n, name, id, case_id)
  loop
    perform pg_temp.run_test(format('F%s %s: its 2 comments are kept', u.n, u.name), 'authenticated', u.id,
      format($q$do $x$
        begin
          if (select count(*) from public.use_case_comments where use_case_id = %1$L) <> 2 then
            raise exception 'there are not 2 comments before the delete';
          end if;
          update public.use_cases set deleted_at = now() where id = %1$L;
          if not found then raise exception 'use case not deleted'; end if;
          perform set_config('role', 'none', true);
          if (select count(*) from public.use_case_comments where use_case_id = %1$L) <> 2 then
            raise exception 'comments are gone';
          end if;
        end $x$ $q$, u.case_id), 'done');
  end loop;


  -- -------------------------------------------------------------------
  -- G. A former manager (now employee) has the rights of an employee,
  --    also with a leftover row in manager_departments
  -- -------------------------------------------------------------------
  update public.profiles set role = 'employee' where id = v_manager;

  perform pg_temp.run_group('G1', 'Former manager deletes an own use case', v_manager, 'manager', 'Idea');
  perform pg_temp.run_group('G2', 'Former manager deletes a use case of an employee in the former department', v_manager, 'A1', 'none', '0 row(s)');
  update public.profiles set role = 'manager' where id = v_manager;


  -- -------------------------------------------------------------------
  -- H. A real DELETE through the API: nobody, also not where "delete" in
  --    the app is allowed
  -- -------------------------------------------------------------------
  for u in
    select x.n, x.name, x.id, c.id as case_id
    from (values (1, 'Employee, own Idea', v_employee, 'A1'), (2, 'Manager, own Idea', v_manager, 'manager'),
                 (3, 'Reviewer, own Idea', v_reviewer, 'reviewer'), (4, 'Reviewer, Idea of an employee', v_reviewer, 'A1'),
                 (5, 'Admin, own Idea', v_admin, 'admin'), (6, 'Admin, Idea of an employee', v_admin, 'A1')) as x (n, name, id, grp)
    join test_cases c on c.grp = x.grp and c.status = 'Idea'
    order by x.n
  loop
    perform pg_temp.run_test(format('H%s Real DELETE: %s', u.n, u.name), 'authenticated', u.id,
      format('delete from public.use_cases where id = %L', u.case_id), v_refused);
  end loop;

  perform pg_temp.run_test('H7 Real DELETE: visitor', 'anon', null,
    format('delete from public.use_cases where id = %L', v_idea_a1), v_refused);

  insert into test_results (test, expected, actual) values
    ('H8 Logged-in users have no delete right on the table', 'false', has_table_privilege('authenticated', 'public.use_cases', 'delete')::text),
    ('H9 Visitors have no delete right on the table', 'false', has_table_privilege('anon', 'public.use_cases', 'delete')::text);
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
