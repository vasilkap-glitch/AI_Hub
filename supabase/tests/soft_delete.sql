-- =====================================================================
-- AI Hub: security tests for soft delete (delete = mark, restore)
-- Run the whole file in Supabase -> SQL Editor, as postgres, after
-- migration 20261225000003_soft_delete.sql.
--
-- Nothing is saved: everything runs in one transaction that ends with
-- ROLLBACK, and every single test is also undone right after it runs.
-- The fake users, departments, areas and use cases are created here.
--
-- Fake data:
--   department A  area A1   the manager is responsible for it
--   department B  area B1   the second manager is responsible for it
--   users: employee, second employee, third employee (has only one use
--          case, a deleted one), manager, second manager, reviewer, admin
--   deleted use cases have a deleted_at in the past, like after an
--   earlier request (inside one transaction now() never moves)
--
-- Result: one table. The first row is the summary, then any FAIL rows,
-- then the rest; every row must say PASS.
-- '1 row(s)' = done. '0 row(s)' = the user does not see the row, so
-- nothing happens. 'refused (42501)' = not allowed.
-- 'refused (23514)' = the values are not allowed.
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
  v_employee   uuid := gen_random_uuid();
  v_employee2  uuid := gen_random_uuid();
  v_employee3  uuid := gen_random_uuid();
  v_manager    uuid := gen_random_uuid();
  v_manager2   uuid := gen_random_uuid();
  v_reviewer   uuid := gen_random_uuid();
  v_admin      uuid := gen_random_uuid();
  v_dept_a     uuid := gen_random_uuid();
  v_dept_b     uuid := gen_random_uuid();
  v_area_a1    uuid := gen_random_uuid();
  v_area_b1    uuid := gen_random_uuid();
  v_idea       uuid := gen_random_uuid();   -- employee, Idea, 2 comments
  v_testing    uuid := gen_random_uuid();   -- employee, Testing
  v_m_idea     uuid := gen_random_uuid();   -- manager, Idea
  v_m_testing  uuid := gen_random_uuid();   -- manager, Testing
  v_deleted    uuid := gen_random_uuid();   -- employee, Testing, deleted by the reviewer, 2 comments
  v_deleted_i  uuid := gen_random_uuid();   -- employee, Idea, deleted by the employee
  v_deleted_3  uuid := gen_random_uuid();   -- third employee, Idea, deleted by the third employee
  v_deleted_r  uuid := gen_random_uuid();   -- reviewer, Idea, deleted by the reviewer
  v_mark       constant text := 'update public.use_cases set deleted_at = now() where id = %L';
  v_restore    constant text := 'update public.use_cases set deleted_at = null where id = %L';
  v_see        constant text := 'select count(*) from public.use_cases where id = %L';
  v_see_com    constant text := 'select count(*) from public.use_case_comments where use_case_id = %L';
  v_add_com    constant text := $q$insert into public.use_case_comments (use_case_id, body) values (%L, 'New comment')$q$;
  v_refused    constant text := 'refused (42501)';
  v_ok         constant text := '1 row(s)';
  v_none       constant text := '0 row(s)';
  u            record;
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
    (v_employee3, 'Test employee 3'),
    (v_manager,   'Test manager'),
    (v_manager2,  'Test manager 2'),
    (v_reviewer,  'Test reviewer'),
    (v_admin,     'Test admin')
  ) as x (id, name);

  update public.profiles set role = 'manager'  where id in (v_manager, v_manager2);
  update public.profiles set role = 'reviewer' where id = v_reviewer;
  update public.profiles set role = 'admin'    where id = v_admin;

  insert into public.manager_departments (manager_id, department_id) values
    (v_manager, v_dept_a), (v_manager2, v_dept_b);

  insert into public.use_cases (id, user_id, title, problem, ai_tool, area_id, status, manager_comment, deleted_at, deleted_by)
  select x.id, x.user_id, 'Soft delete test', 'Temporary row', 'Claude', v_area_a1, x.status, x.manager_comment,
         case when x.deleted_by is not null then timestamptz '2026-12-01 10:00+01' end, x.deleted_by
  from (values
    (v_idea,      v_employee,  'Idea',    null,       null),
    (v_testing,   v_employee,  'Testing', 'Good one', null),
    (v_m_idea,    v_manager,   'Idea',    null,       null),
    (v_m_testing, v_manager,   'Testing', null,       null),
    (v_deleted,   v_employee,  'Testing', 'Good one', v_reviewer),
    (v_deleted_i, v_employee,  'Idea',    null,       v_employee),
    (v_deleted_3, v_employee3, 'Idea',    null,       v_employee3),
    (v_deleted_r, v_reviewer,  'Idea',    null,       v_reviewer)
  ) as x (id, user_id, status, manager_comment, deleted_by);

  insert into public.use_case_comments (use_case_id, author_id, author_name, author_role, body)
  select c.id, a.id, a.name, a.role, 'Temporary comment'
  from (values (v_idea), (v_deleted)) as c (id)
  cross join (values (v_employee, 'Test employee', 'employee'), (v_manager, 'Test manager', 'manager')) as a (id, name, role);


  -- -------------------------------------------------------------------
  -- A. Who may delete (mark as deleted)
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('A1 Author deletes an own Idea', 'authenticated', v_employee, format(v_mark, v_idea), v_ok);
  perform pg_temp.run_test('A2 Author deletes an own Idea the way the app does (the id comes back)', 'authenticated', v_employee,
    format($q$with x as (update public.use_cases set deleted_at = '2000-01-01' where id = %L and user_id = %L and status = 'Idea' and deleted_at is null returning id) select count(*) from x$q$, v_idea, v_employee), '1');
  perform pg_temp.run_test('A3 Author deletes an own use case with status Testing', 'authenticated', v_employee, format(v_mark, v_testing), v_refused);
  perform pg_temp.run_test('A4 Reviewer deletes a use case with status Testing', 'authenticated', v_reviewer, format(v_mark, v_testing), v_ok);
  perform pg_temp.run_test('A5 Admin deletes a use case with status Testing', 'authenticated', v_admin, format(v_mark, v_testing), v_ok);
  perform pg_temp.run_test('A6 Manager deletes an Idea of an employee in the own department', 'authenticated', v_manager, format(v_mark, v_idea), v_refused);
  perform pg_temp.run_test('A7 Manager deletes an Idea of an employee in another department', 'authenticated', v_manager2, format(v_mark, v_idea), v_refused);
  perform pg_temp.run_test('A8 Another employee deletes the Idea', 'authenticated', v_employee2, format(v_mark, v_idea), v_none);
  perform pg_temp.run_test('A9 Manager deletes an own Idea', 'authenticated', v_manager, format(v_mark, v_m_idea), v_ok);
  perform pg_temp.run_test('A10 Manager deletes an own use case with status Testing', 'authenticated', v_manager, format(v_mark, v_m_testing), v_refused);
  perform pg_temp.run_test('A11 Visitor deletes the Idea', 'anon', null, format(v_mark, v_idea), v_refused);
  -- A6 would also be refused by the SELECT policies (the manager may not
  -- see the row after the change), so the trigger is checked by its text.
  perform pg_temp.run_test('A12 In A6 it is the trigger that refuses the manager', 'authenticated', v_manager,
    format($q$do $x$
      begin
        update public.use_cases set deleted_at = now() where id = %L;
        raise exception 'deleted';
      exception when insufficient_privilege then
        if sqlerrm not like 'Only the author%%' then raise exception 'refused by something else: %%', sqlerrm; end if;
      end $x$ $q$, v_idea), 'done');


  -- -------------------------------------------------------------------
  -- B. The database sets deleted_at and deleted_by
  --    The result is read as postgres (role none).
  -- -------------------------------------------------------------------
  for u in
    select * from (values (1, 'Author', v_employee, v_idea), (2, 'Reviewer', v_reviewer, v_testing)) as x (n, name, id, case_id)
  loop
    perform pg_temp.run_test(format('B%s %s sends a false time and user: ignored; status, comment and thread stay', u.n, u.name), 'authenticated', u.id,
      format($q$do $x$
        declare v_before public.use_cases; v_after public.use_cases; v_comments bigint;
        begin
          perform set_config('role', 'none', true);
          select * into v_before from public.use_cases where id = %1$L;
          select count(*) into v_comments from public.use_case_comments where use_case_id = %1$L;
          perform set_config('role', 'authenticated', true);
          update public.use_cases set deleted_at = '2000-01-01', deleted_by = %2$L where id = %1$L;
          perform set_config('role', 'none', true);
          select * into v_after from public.use_cases where id = %1$L;
          if v_after.deleted_at is distinct from now() then raise exception 'wrong deleted_at'; end if;
          if v_after.deleted_by is distinct from %3$L::uuid then raise exception 'wrong deleted_by'; end if;
          if v_after.status <> v_before.status or v_after.manager_comment is distinct from v_before.manager_comment then
            raise exception 'status or comment changed';
          end if;
          if (select count(*) from public.use_case_comments where use_case_id = %1$L) <> v_comments then
            raise exception 'comments changed';
          end if;
        end $x$ $q$, u.case_id, v_employee2, u.id), 'done');
  end loop;

  perform pg_temp.run_test('B3 Author writes only deleted_by', 'authenticated', v_employee,
    format('update public.use_cases set deleted_by = %L where id = %L', v_employee, v_idea), v_refused);
  perform pg_temp.run_test('B4 Reviewer writes only deleted_by', 'authenticated', v_reviewer,
    format('update public.use_cases set deleted_by = %L where id = %L', v_reviewer, v_idea), v_refused);
  perform pg_temp.run_test('B5 Author deletes and changes the title together', 'authenticated', v_employee,
    format($q$update public.use_cases set deleted_at = now(), title = 'x' where id = %L$q$, v_idea), v_refused);
  perform pg_temp.run_test('B6 Reviewer deletes and changes the status together', 'authenticated', v_reviewer,
    format($q$update public.use_cases set deleted_at = now(), status = 'In use' where id = %L$q$, v_testing), v_refused);
  perform pg_temp.run_test('B7 Reviewer deletes and changes the manager comment together', 'authenticated', v_reviewer,
    format($q$update public.use_cases set deleted_at = now(), manager_comment = 'x' where id = %L$q$, v_testing), v_refused);


  -- -------------------------------------------------------------------
  -- C. Who sees a deleted use case
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('C1 Author sees an own use case deleted by the reviewer', 'authenticated', v_employee, format(v_see, v_deleted), '0');
  perform pg_temp.run_test('C2 Author sees an own use case they deleted earlier', 'authenticated', v_employee, format(v_see, v_deleted_i), '0');
  perform pg_temp.run_test('C3 Manager of the department sees it', 'authenticated', v_manager, format(v_see, v_deleted), '0');
  perform pg_temp.run_test('C4 Manager of another department sees it', 'authenticated', v_manager2, format(v_see, v_deleted), '0');
  perform pg_temp.run_test('C5 Another employee sees it', 'authenticated', v_employee2, format(v_see, v_deleted), '0');
  perform pg_temp.run_test('C6 Reviewer sees it', 'authenticated', v_reviewer, format(v_see, v_deleted), '1');
  perform pg_temp.run_test('C7 Admin sees it', 'authenticated', v_admin, format(v_see, v_deleted), '1');
  perform pg_temp.run_test('C8 Visitor sees it', 'anon', null, format(v_see, v_deleted), v_refused);
  perform pg_temp.run_test('C9 Author still sees an own use case that is not deleted', 'authenticated', v_employee, format(v_see, v_testing), '1');
  perform pg_temp.run_test('C10 Manager still sees a use case that is not deleted', 'authenticated', v_manager, format(v_see, v_testing), '1');
  perform pg_temp.run_test('C11 Reviewer deletes a use case: the author does not see it from that moment', 'authenticated', v_reviewer,
    format($q$do $x$
      begin
        update public.use_cases set deleted_at = now() where id = %L;
        perform set_config('request.jwt.claims', json_build_object('sub', %L::text, 'role', 'authenticated')::text, true);
        if exists (select 1 from public.use_cases where id = %L) then raise exception 'still visible'; end if;
      end $x$ $q$, v_testing, v_employee, v_testing), 'done');


  -- -------------------------------------------------------------------
  -- D. A deleted use case cannot be changed
  --    D1-D7: the reviewer's own deleted Idea, so only the rule about
  --    deleted use cases can refuse the change.
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('D1 Reviewer changes the title', 'authenticated', v_reviewer,
    format($q$update public.use_cases set title = 'x' where id = %L$q$, v_deleted_r), v_refused);
  perform pg_temp.run_test('D2 Reviewer changes the status', 'authenticated', v_reviewer,
    format($q$update public.use_cases set status = 'Testing' where id = %L$q$, v_deleted_r), v_refused);
  perform pg_temp.run_test('D3 Reviewer changes the manager comment', 'authenticated', v_reviewer,
    format($q$update public.use_cases set manager_comment = 'x' where id = %L$q$, v_deleted_r), v_refused);
  perform pg_temp.run_test('D4 Reviewer changes deleted_at', 'authenticated', v_reviewer,
    format(v_mark, v_deleted_r), v_refused);
  perform pg_temp.run_test('D5 Reviewer changes deleted_by', 'authenticated', v_reviewer,
    format('update public.use_cases set deleted_by = %L where id = %L', v_employee, v_deleted_r), v_refused);
  perform pg_temp.run_test('D6 Reviewer empties only deleted_by', 'authenticated', v_reviewer,
    format('update public.use_cases set deleted_by = null where id = %L', v_deleted_r), v_refused);
  perform pg_temp.run_test('D7 Admin changes the status', 'authenticated', v_admin,
    format($q$update public.use_cases set status = 'Testing' where id = %L$q$, v_deleted_r), v_refused);
  perform pg_temp.run_test('D8 Author changes the title of an own deleted Idea', 'authenticated', v_employee,
    format($q$update public.use_cases set title = 'x' where id = %L$q$, v_deleted_i), v_none);
  perform pg_temp.run_test('D9 Manager changes the status', 'authenticated', v_manager,
    format($q$update public.use_cases set status = 'Rejected' where id = %L$q$, v_deleted_i), v_none);
  -- Without WHERE the SELECT policies are not used, so the update reaches the hidden row
  perform pg_temp.run_test('D10 Third employee changes the title, without WHERE', 'authenticated', v_employee3,
    $q$update public.use_cases set title = 'x'$q$, v_refused);


  -- -------------------------------------------------------------------
  -- E. Restore
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('E1 Reviewer restores', 'authenticated', v_reviewer, format(v_restore, v_deleted), v_ok);
  perform pg_temp.run_test('E2 Admin restores', 'authenticated', v_admin, format(v_restore, v_deleted), v_ok);
  perform pg_temp.run_test('E3 Author restores an own use case', 'authenticated', v_employee, format(v_restore, v_deleted), v_none);
  perform pg_temp.run_test('E4 Author restores an own Idea they deleted', 'authenticated', v_employee, format(v_restore, v_deleted_i), v_none);
  perform pg_temp.run_test('E5 Third employee restores the own Idea, without WHERE', 'authenticated', v_employee3,
    'update public.use_cases set deleted_at = null, deleted_by = null', v_refused);
  perform pg_temp.run_test('E6 Manager of the department restores', 'authenticated', v_manager, format(v_restore, v_deleted), v_none);
  perform pg_temp.run_test('E7 Visitor restores', 'anon', null, format(v_restore, v_deleted), v_refused);

  perform pg_temp.run_test('E8 After restore: same status, manager comment and thread; deleted_by is empty; the author sees it again', 'authenticated', v_reviewer,
    format($q$do $x$
      declare v_row public.use_cases;
      begin
        update public.use_cases set deleted_at = null, deleted_by = %2$L where id = %1$L;
        perform set_config('request.jwt.claims', json_build_object('sub', %2$L::text, 'role', 'authenticated')::text, true);
        select * into v_row from public.use_cases where id = %1$L;
        if v_row.id is null then raise exception 'the author does not see it'; end if;
        if v_row.status <> 'Testing' or v_row.manager_comment is distinct from 'Good one' then raise exception 'changed'; end if;
        if v_row.deleted_at is not null or v_row.deleted_by is not null then raise exception 'still marked'; end if;
        if (select count(*) from public.use_case_comments where use_case_id = %1$L) <> 2 then raise exception 'comments'; end if;
      end $x$ $q$, v_deleted, v_employee), 'done');

  perform pg_temp.run_test('E9 Reviewer restores and changes the status together', 'authenticated', v_reviewer,
    format($q$update public.use_cases set deleted_at = null, status = 'In use' where id = %L$q$, v_deleted), v_refused);
  perform pg_temp.run_test('E10 Reviewer restores and changes the manager comment together', 'authenticated', v_reviewer,
    format($q$update public.use_cases set deleted_at = null, manager_comment = 'x' where id = %L$q$, v_deleted), v_refused);
  perform pg_temp.run_test('E11 Reviewer restores an own Idea and changes the title together', 'authenticated', v_reviewer,
    format($q$update public.use_cases set deleted_at = null, title = 'x' where id = %L$q$, v_deleted_r), v_refused);


  -- -------------------------------------------------------------------
  -- F. Real DELETE: nobody through the API
  -- -------------------------------------------------------------------
  for u in
    select * from (values (1, 'Author', v_employee, v_idea), (2, 'Manager', v_manager, v_m_idea), (3, 'Reviewer', v_reviewer, v_idea),
                          (4, 'Admin', v_admin, v_idea), (5, 'Admin, already deleted,', v_admin, v_deleted)) as x (n, name, id, case_id)
  loop
    perform pg_temp.run_test(format('F%s %s sends a real DELETE', u.n, u.name), 'authenticated', u.id,
      format('delete from public.use_cases where id = %L', u.case_id), v_refused);
  end loop;

  insert into test_results (test, expected, actual) values
    ('F6 Logged-in users have no delete right on the table', 'false', has_table_privilege('authenticated', 'public.use_cases', 'delete')::text),
    ('F7 Visitors have no delete right on the table', 'false', has_table_privilege('anon', 'public.use_cases', 'delete')::text),
    ('F8 There is no policy for DELETE', '0',
      (select count(*) from pg_policies where schemaname = 'public' and tablename = 'use_cases' and cmd in ('DELETE', 'ALL'))::text);

  perform pg_temp.run_test('F9 In the SQL Editor a real DELETE works and takes the comments', 'none', null,
    format($q$do $x$
      begin
        delete from public.use_cases where id = %1$L;
        if not found then raise exception 'not deleted'; end if;
        if exists (select 1 from public.use_case_comments where use_case_id = %1$L) then raise exception 'comments left behind'; end if;
      end $x$ $q$, v_deleted), 'done');


  -- -------------------------------------------------------------------
  -- G. Comments
  -- -------------------------------------------------------------------
  for u in
    select * from (values (1, 'Author', v_employee, '0', v_refused), (2, 'Manager', v_manager, '0', v_refused),
                          (3, 'Another employee', v_employee2, '0', v_refused),
                          (4, 'Reviewer', v_reviewer, '2', v_refused), (5, 'Admin', v_admin, '2', v_refused)) as x (n, name, id, sees, adds)
  loop
    perform pg_temp.run_test(format('G%s.1 %s reads the comments of a deleted use case', u.n, u.name), 'authenticated', u.id, format(v_see_com, v_deleted), u.sees);
    perform pg_temp.run_test(format('G%s.2 %s comments on a deleted use case', u.n, u.name), 'authenticated', u.id, format(v_add_com, v_deleted), u.adds);
  end loop;

  for u in
    select * from (values (6, 'Author', v_employee), (7, 'Manager', v_manager), (8, 'Reviewer', v_reviewer)) as x (n, name, id)
  loop
    perform pg_temp.run_test(format('G%s.1 %s still reads the comments of a use case that is not deleted', u.n, u.name), 'authenticated', u.id, format(v_see_com, v_idea), '2');
    perform pg_temp.run_test(format('G%s.2 %s still comments on a use case that is not deleted', u.n, u.name), 'authenticated', u.id, format(v_add_com, v_idea), v_ok);
  end loop;


  -- -------------------------------------------------------------------
  -- H. New use cases, and the rules of the table itself
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('H1 Employee adds a use case that is already deleted', 'authenticated', v_employee,
    format($q$insert into public.use_cases (title, problem, ai_tool, area_id, deleted_at) values ('x', 'x', 'Claude', %L, now())$q$, v_area_a1), v_refused);
  perform pg_temp.run_test('H2 Reviewer adds a use case that is already deleted', 'authenticated', v_reviewer,
    format($q$insert into public.use_cases (title, problem, ai_tool, area_id, deleted_at, deleted_by) values ('x', 'x', 'Claude', %L, now(), %L)$q$, v_area_a1, v_reviewer), v_refused);
  perform pg_temp.run_test('H3 Employee adds a use case with only deleted_by', 'authenticated', v_employee,
    format($q$insert into public.use_cases (title, problem, ai_tool, area_id, deleted_by) values ('x', 'x', 'Claude', %L, %L)$q$, v_area_a1, v_employee), v_refused);
  perform pg_temp.run_test('H4 Employee adds a normal use case', 'authenticated', v_employee,
    format($q$insert into public.use_cases (title, problem, ai_tool, area_id) values ('x', 'x', 'Claude', %L)$q$, v_area_a1), v_ok);
  perform pg_temp.run_test('H5 In the SQL Editor: deleted_by without deleted_at', 'none', null,
    format('update public.use_cases set deleted_by = %L where id = %L', v_admin, v_idea), 'refused (23514)');
  perform pg_temp.run_test('H6 The profile of who deleted it is removed: the use case stays deleted, deleted_by is empty', 'none', null,
    format($q$do $x$
      begin
        delete from public.profiles where id = %L;
        if not exists (select 1 from public.use_cases where id = %L and deleted_at is not null and deleted_by is null) then
          raise exception 'wrong';
        end if;
      end $x$ $q$, v_reviewer, v_deleted), 'done');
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
