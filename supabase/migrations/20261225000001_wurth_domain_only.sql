-- =====================================================================
-- AI Hub: registration only with a @wurth.com.mk address
--
-- A trigger on auth.users checks the email of every new user before the
-- row is saved. Leading and trailing spaces and capital letters do not
-- matter; the whole address must be <name>@wurth.com.mk, where <name>
-- has no @ and no spaces.
--   allowed   ana@wurth.com.mk, ANA@WURTH.COM.MK
--   refused   ana@gmail.com, ana@wurth.com.mk.evil.com,
--             ana@evilwurth.com.mk, ana@sub.wurth.com.mk,
--             a@b@wurth.com.mk, an empty or missing address
--
-- It applies to every way of creating a user, also from the Supabase
-- dashboard. Users who already exist are not checked and not changed.
-- The sign-up form checks the same rule first, so that the user sees a
-- clear message; this trigger is the real protection.
-- The trigger that creates the profile (on_auth_user_created) does not
-- change: it runs after the insert, so only for allowed addresses.
--
-- Run once in Supabase -> SQL Editor, after
-- 20261224000002_delete_rule.sql. It is safe to run it again.
-- All or nothing: if any statement fails, nothing is saved.
-- =====================================================================

begin;


create or replace function public.enforce_wurth_email_domain()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- coalesce: a missing address must be refused too, not skipped
  if lower(trim(coalesce(new.email, ''))) !~ '^[^@[:space:]]+@wurth\.com\.mk$' then
    raise exception 'Registration is open only for @wurth.com.mk addresses'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

-- Only the trigger uses this function; nobody may call it through the API.
revoke execute on function public.enforce_wurth_email_domain() from public, anon, authenticated;

drop trigger if exists enforce_wurth_email_domain on auth.users;

create trigger enforce_wurth_email_domain
  before insert on auth.users
  for each row execute function public.enforce_wurth_email_domain();


commit;
