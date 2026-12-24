-- =====================================================================
-- AI Use-Case Tracker: security tests for the comments
-- Run the whole file in Supabase -> SQL Editor, as postgres, after
-- migration 20261224000001_departments_areas.sql.
--
-- Nothing is saved: everything runs in one transaction that ends with
-- ROLLBACK, and every single test is also undone right after it runs.
--
-- The file does not need any existing data: it creates two employees
-- ('Ana test', 'Bojan test') and a manager ('Demo Manager', responsible
-- for the department of the test use case), and ROLLBACK removes them.
--
-- Result: one table. The first row is the summary; every row must say
-- PASS. 'refused (42501)' = no permission, 'refused (23514)' = the value
-- breaks a check, 'refused (23502)' = the value is missing.
-- =====================================================================

begin;

create temp table test_results (
  test_no  int generated always as identity,
  test     text,
  expected text,
  actual   text
) on commit drop;


-- ---------------------------------------------------------------------
-- Runs one statement as the given user and writes down what happened.
--   p_role: 'authenticated' (logged in) or 'anon' (signed out)
--   SELECT / WITH  -> actual is the returned value
--   other commands -> actual is the number of changed rows
--   an error       -> actual is 'refused (<code>)'
-- The inner block always ends with an exception, so the role, the user
-- and any change made by the test are undone.
-- ---------------------------------------------------------------------

create function pg_temp.run_test(p_test text, p_role text, p_user uuid, p_sql text, p_expected text)
returns void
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

  insert into test_results (test, expected, actual)
  values (p_test, p_expected, v_actual);
end;
$$;


do $$
declare
  v_ana      uuid := gen_random_uuid();
  v_bojan    uuid := gen_random_uuid();
  v_manager  uuid := gen_random_uuid();
  v_area     uuid;
  v_case     uuid := gen_random_uuid();   -- temporary use case of Ana
  v_c_ana    uuid := gen_random_uuid();   -- comment written by Ana
  v_c_mgr    uuid := gen_random_uuid();   -- comment written by the manager
  v_old_date constant timestamptz := '2026-12-15 10:00:00+01';
  v_refused  constant text := 'refused (42501)';
begin
  -- -------------------------------------------------------------------
  -- Setup (as postgres, undone by ROLLBACK)
  -- -------------------------------------------------------------------
  -- The sign-up trigger creates the profiles. These users have no
  -- password and cannot log in.
  insert into auth.users (id, aud, role, email, raw_user_meta_data)
  select x.id, 'authenticated', 'authenticated', x.id || '@example.invalid', jsonb_build_object('full_name', x.name)
  from (values (v_ana, 'Ana test'), (v_bojan, 'Bojan test'), (v_manager, 'Demo Manager')) as x (id, name);

  update public.profiles set role = 'manager' where id = v_manager;

  select id into v_area from public.areas order by code limit 1;

  insert into public.manager_departments (manager_id, department_id)
  select v_manager, a.department_id from public.areas a where a.id = v_area;

  insert into public.use_cases (id, user_id, title, problem, ai_tool, area_id, manager_comment)
  values (v_case, v_ana, 'Security test', 'Temporary row for the security test', 'Claude', v_area, 'Original manager comment');

  -- An old date, so that "not changed" and "set to now" can be told apart.
  update public.use_cases set manager_comment_at = v_old_date where id = v_case;

  insert into public.use_case_comments (id, use_case_id, author_id, author_name, author_role, body)
  values (v_c_ana, v_case, v_ana,     'Ana test',     'employee', 'Comment by Ana'),
         (v_c_mgr, v_case, v_manager, 'Demo Manager', 'manager',  'Comment by the manager');


  -- -------------------------------------------------------------------
  -- A. What must work (otherwise the refusals below prove nothing)
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('A1 Ana reads the comments on Ana''s own use case', 'authenticated', v_ana,
    format('select count(*) from public.use_case_comments where use_case_id = %L', v_case), '2');

  perform pg_temp.run_test('A2 Ana adds a comment; author, role and time come from the database', 'authenticated', v_ana,
    format($q$with i as (insert into public.use_case_comments (use_case_id, body) values (%L, 'Hello') returning *)
              select (author_id = %L and author_name = 'Ana test' and author_role = 'employee' and created_at = now())::text from i$q$,
           v_case, v_ana), 'true');

  perform pg_temp.run_test('A3 Manager reads the comments on Ana''s use case', 'authenticated', v_manager,
    format('select count(*) from public.use_case_comments where use_case_id = %L', v_case), '2');

  perform pg_temp.run_test('A4 Manager adds a comment; author, role and time come from the database', 'authenticated', v_manager,
    format($q$with i as (insert into public.use_case_comments (use_case_id, body) values (%L, 'Hello') returning *)
              select (author_id = %L and author_name = 'Demo Manager' and author_role = 'manager' and created_at = now())::text from i$q$,
           v_case, v_manager), 'true');


  -- -------------------------------------------------------------------
  -- B. Another employee cannot read or add comments
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('B1 Bojan reads the comments on Ana''s use case', 'authenticated', v_bojan,
    format('select count(*) from public.use_case_comments where use_case_id = %L', v_case), '0');

  perform pg_temp.run_test('B2 Bojan reads any comment on a use case of someone else', 'authenticated', v_bojan,
    format('select count(*) from public.use_case_comments c
            where not exists (select 1 from public.use_cases u where u.id = c.use_case_id and u.user_id = %L)', v_bojan), '0');

  perform pg_temp.run_test('B3 Bojan adds a comment to Ana''s use case', 'authenticated', v_bojan,
    format($q$insert into public.use_case_comments (use_case_id, body) values (%L, 'Hello')$q$, v_case), v_refused);


  -- -------------------------------------------------------------------
  -- C. Faking the author or the time is refused
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('C1 Ana sends a fake author_name', 'authenticated', v_ana,
    format($q$insert into public.use_case_comments (use_case_id, body, author_name) values (%L, 'Fake', 'Demo Manager')$q$, v_case), v_refused);

  perform pg_temp.run_test('C2 Ana sends a fake author_role', 'authenticated', v_ana,
    format($q$insert into public.use_case_comments (use_case_id, body, author_role) values (%L, 'Fake', 'manager')$q$, v_case), v_refused);

  perform pg_temp.run_test('C3 Ana sends a fake created_at', 'authenticated', v_ana,
    format($q$insert into public.use_case_comments (use_case_id, body, created_at) values (%L, 'Fake', '2020-01-01')$q$, v_case), v_refused);

  perform pg_temp.run_test('C4 Ana sends a fake author_id', 'authenticated', v_ana,
    format($q$insert into public.use_case_comments (use_case_id, body, author_id) values (%L, 'Fake', %L)$q$, v_case, v_manager), v_refused);

  perform pg_temp.run_test('C5 Manager sends a fake author_name', 'authenticated', v_manager,
    format($q$insert into public.use_case_comments (use_case_id, body, author_name) values (%L, 'Fake', 'Ana test')$q$, v_case), v_refused);


  -- -------------------------------------------------------------------
  -- D. Nobody can edit or delete a comment
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('D1 Ana edits Ana''s own comment', 'authenticated', v_ana,
    format($q$update public.use_case_comments set body = 'Changed' where id = %L$q$, v_c_ana), v_refused);

  perform pg_temp.run_test('D2 Ana deletes Ana''s own comment', 'authenticated', v_ana,
    format('delete from public.use_case_comments where id = %L', v_c_ana), v_refused);

  perform pg_temp.run_test('D3 Manager edits the manager''s own comment', 'authenticated', v_manager,
    format($q$update public.use_case_comments set body = 'Changed' where id = %L$q$, v_c_mgr), v_refused);

  perform pg_temp.run_test('D4 Manager deletes Ana''s comment', 'authenticated', v_manager,
    format('delete from public.use_case_comments where id = %L', v_c_ana), v_refused);

  perform pg_temp.run_test('D5 Bojan edits Ana''s comment', 'authenticated', v_bojan,
    format($q$update public.use_case_comments set body = 'Changed' where id = %L$q$, v_c_ana), v_refused);

  perform pg_temp.run_test('D6 Bojan deletes Ana''s comment', 'authenticated', v_bojan,
    format('delete from public.use_case_comments where id = %L', v_c_ana), v_refused);


  -- -------------------------------------------------------------------
  -- E. A signed-out visitor gets nothing
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('E1 Visitor reads comments', 'anon', null,
    'select count(*) from public.use_case_comments', v_refused);

  perform pg_temp.run_test('E2 Visitor adds a comment', 'anon', null,
    format($q$insert into public.use_case_comments (use_case_id, body) values (%L, 'Hello')$q$, v_case), v_refused);

  perform pg_temp.run_test('E3 Visitor edits a comment', 'anon', null,
    format($q$update public.use_case_comments set body = 'Changed' where id = %L$q$, v_c_ana), v_refused);

  perform pg_temp.run_test('E4 Visitor deletes a comment', 'anon', null,
    format('delete from public.use_case_comments where id = %L', v_c_ana), v_refused);

  perform pg_temp.run_test('E5 Visitor reads use cases', 'anon', null,
    'select count(*) from public.use_cases', v_refused);

  perform pg_temp.run_test('E6 Visitor reads profiles', 'anon', null,
    'select count(*) from public.profiles', v_refused);


  -- -------------------------------------------------------------------
  -- F. Too long or empty comments are refused
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('F1 Comment with exactly 1000 characters is accepted', 'authenticated', v_ana,
    format($q$insert into public.use_case_comments (use_case_id, body) values (%L, repeat('x', 1000))$q$, v_case), '1 row(s)');

  perform pg_temp.run_test('F2 Comment with 1001 characters', 'authenticated', v_ana,
    format($q$insert into public.use_case_comments (use_case_id, body) values (%L, repeat('x', 1001))$q$, v_case), 'refused (23514)');

  perform pg_temp.run_test('F3 Empty comment', 'authenticated', v_ana,
    format($q$insert into public.use_case_comments (use_case_id, body) values (%L, '')$q$, v_case), 'refused (23514)');

  perform pg_temp.run_test('F4 Comment with only spaces', 'authenticated', v_ana,
    format($q$insert into public.use_case_comments (use_case_id, body) values (%L, '     ')$q$, v_case), 'refused (23514)');

  perform pg_temp.run_test('F5 Comment with only new lines', 'authenticated', v_ana,
    format($q$insert into public.use_case_comments (use_case_id, body) values (%L, E'\n\n\n')$q$, v_case), 'refused (23514)');

  perform pg_temp.run_test('F6 Comment without text (NULL)', 'authenticated', v_ana,
    format('insert into public.use_case_comments (use_case_id, body) values (%L, null)', v_case), 'refused (23502)');


  -- -------------------------------------------------------------------
  -- G. An employee cannot change status, manager_comment or
  --    manager_comment_at. A date sent by the browser gives no error:
  --    the database ignores it and keeps its own value.
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('G1 Ana changes the status of Ana''s own use case', 'authenticated', v_ana,
    format($q$update public.use_cases set status = 'In use' where id = %L$q$, v_case), v_refused);

  perform pg_temp.run_test('G2 Ana changes the manager comment', 'authenticated', v_ana,
    format($q$update public.use_cases set manager_comment = 'Changed by Ana' where id = %L$q$, v_case), v_refused);

  perform pg_temp.run_test('G3 Ana removes the manager comment', 'authenticated', v_ana,
    format('update public.use_cases set manager_comment = null where id = %L', v_case), v_refused);

  perform pg_temp.run_test('G4 Ana sends another manager_comment_at: the old date stays', 'authenticated', v_ana,
    format($q$with u as (update public.use_cases set manager_comment_at = '2020-01-01' where id = %L returning manager_comment_at)
              select (manager_comment_at = %L::timestamptz)::text from u$q$, v_case, v_old_date), 'true');

  perform pg_temp.run_test('G5 Ana adds a use case with a manager_comment_at: it stays empty', 'authenticated', v_ana,
    format($q$with i as (insert into public.use_cases (title, problem, ai_tool, area_id, manager_comment_at)
                         values ('Security test 2', 'Temporary', 'Claude', %L, '2020-01-01') returning manager_comment_at)
              select (manager_comment_at is null)::text from i$q$, v_area), 'true');

  perform pg_temp.run_test('G6 Manager sends another manager_comment_at: the old date stays', 'authenticated', v_manager,
    format($q$with u as (update public.use_cases set manager_comment_at = '2020-01-01' where id = %L returning manager_comment_at)
              select (manager_comment_at = %L::timestamptz)::text from u$q$, v_case, v_old_date), 'true');

  perform pg_temp.run_test('G7 Manager edits the manager comment: the date becomes now', 'authenticated', v_manager,
    format($q$with u as (update public.use_cases set manager_comment = 'Edited', manager_comment_at = '2020-01-01' where id = %L returning manager_comment_at)
              select (manager_comment_at = now())::text from u$q$, v_case), 'true');


  -- -------------------------------------------------------------------
  -- H. An employee reads only their own profile
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('H1 Ana reads all profiles: only one, Ana''s own', 'authenticated', v_ana,
    format('select count(*) || '' profile, own: '' || bool_and(id = %L) from public.profiles', v_ana), '1 profile, own: true');

  perform pg_temp.run_test('H2 Bojan reads all profiles: only one, Bojan''s own', 'authenticated', v_bojan,
    format('select count(*) || '' profile, own: '' || bool_and(id = %L) from public.profiles', v_bojan), '1 profile, own: true');

  perform pg_temp.run_test('H3 Ana reads the manager''s profile', 'authenticated', v_ana,
    format('select count(*) from public.profiles where id = %L', v_manager), '0');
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
order by test_no;

rollback;
