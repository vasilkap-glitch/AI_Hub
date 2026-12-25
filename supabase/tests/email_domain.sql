-- =====================================================================
-- AI Hub: security tests for registration only with @wurth.com.mk
-- Run the whole file in Supabase -> SQL Editor, as postgres, after
-- migration 20261225000001_wurth_domain_only.sql.
--
-- Nothing is saved: everything runs in one transaction that ends with
-- ROLLBACK, and every single test is also undone right after it runs.
-- No email is sent: the rows are written straight into the table.
-- Every address starts with a random text, so it cannot be the address
-- of a real user.
--
-- Result: one table. The first row is the summary, then any FAIL rows,
-- then the rest; every row must say PASS.
-- 'saved, 1 profile' = the user was accepted and the other trigger made
-- the profile. 'refused (23514)' = the domain rule stopped it.
-- =====================================================================

begin;

create temp table test_results (
  test_no  int generated always as identity,
  test     text,
  expected text,
  actual   text
) on commit drop;


-- ---------------------------------------------------------------------
-- Tries to create a user with this address and returns what happened.
-- The inner block always ends with an exception, so the user is undone.
-- ---------------------------------------------------------------------

create function pg_temp.try_email(p_email text)
returns text
language plpgsql
as $$
declare
  v_id     uuid := gen_random_uuid();
  v_actual text;
begin
  begin
    insert into auth.users (id, aud, role, email, raw_user_meta_data)
    values (v_id, 'authenticated', 'authenticated', p_email, jsonb_build_object('full_name', 'Domain test'));

    select 'saved, ' || count(*) || ' profile' into v_actual from public.profiles where id = v_id;

    raise exception using errcode = 'UNDO1', message = 'undo this test';
  exception
    when sqlstate 'UNDO1' then
      null;
    when others then
      v_actual := 'refused (' || sqlstate || ')';
  end;

  return v_actual;
end;
$$;

create function pg_temp.run_test(p_test text, p_email text, p_expected text)
returns void
language sql
as $$
  insert into test_results (test, expected, actual)
  values (p_test, p_expected, pg_temp.try_email(p_email));
$$;


do $$
declare
  v_name    text := 'domain-test-' || gen_random_uuid();
  v_saved   constant text := 'saved, 1 profile';
  v_refused constant text := 'refused (23514)';
begin
  -- -------------------------------------------------------------------
  -- A. Allowed
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('A1 name@wurth.com.mk', v_name || '@wurth.com.mk', v_saved);
  perform pg_temp.run_test('A2 Capital letters: NAME@WURTH.COM.MK', upper(v_name) || '@WURTH.COM.MK', v_saved);
  perform pg_temp.run_test('A3 Capital letters and spaces around the address', '  ' || upper(v_name) || '@WURTH.COM.MK ', v_saved);
  perform pg_temp.run_test('A4 Dot and plus in the name', v_name || '.a+b@wurth.com.mk', v_saved);

  -- -------------------------------------------------------------------
  -- B. Another domain
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('B1 name@gmail.com', v_name || '@gmail.com', v_refused);
  perform pg_temp.run_test('B2 name@wurth.com.mk.evil.com', v_name || '@wurth.com.mk.evil.com', v_refused);
  perform pg_temp.run_test('B3 name@evilwurth.com.mk', v_name || '@evilwurth.com.mk', v_refused);
  perform pg_temp.run_test('B4 name@sub.wurth.com.mk', v_name || '@sub.wurth.com.mk', v_refused);
  perform pg_temp.run_test('B5 name@wurthXcom.mk (the dot is a real dot)', v_name || '@wurthXcom.mk', v_refused);
  perform pg_temp.run_test('B6 name@wurth.com', v_name || '@wurth.com', v_refused);

  -- -------------------------------------------------------------------
  -- C. Not a valid address
  -- -------------------------------------------------------------------
  perform pg_temp.run_test('C1 Empty address', '', v_refused);
  perform pg_temp.run_test('C2 Only spaces', '   ', v_refused);
  perform pg_temp.run_test('C3 No address at all (NULL)', null, v_refused);
  perform pg_temp.run_test('C4 Without @', v_name || 'wurth.com.mk', v_refused);
  perform pg_temp.run_test('C5 Two @: a@b@wurth.com.mk', v_name || '@b@wurth.com.mk', v_refused);
  perform pg_temp.run_test('C6 Nothing before the @', '@wurth.com.mk', v_refused);
  perform pg_temp.run_test('C7 Space inside the name', v_name || ' b@wurth.com.mk', v_refused);
  perform pg_temp.run_test('C8 Second line after a valid address', v_name || '@wurth.com.mk' || chr(10) || 'x@evil.com', v_refused);

  -- -------------------------------------------------------------------
  -- D. The function cannot be called through the API
  -- -------------------------------------------------------------------
  insert into test_results (test, expected, actual)
  select 'D1 No execute right for ' || r.name, 'false',
         has_function_privilege(r.name, 'public.enforce_wurth_email_domain()', 'execute')::text
  from (values ('anon'), ('authenticated')) as r (name);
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
