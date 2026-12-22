-- Login lockout without the secret key.
-- The login page now calls these with the normal (publishable) key, so:
--  * the limits are fixed here (5 failed tries in 15 minutes -> locked 15 minutes);
--    callers can no longer choose them, so nobody can set a 60-day lock;
--  * a lock can be cleared only by the person who just signed in, for their own email.
-- Recording a failed try is open to anyone, which is no more than typing a wrong password.

drop function if exists public.login_failed(text, integer, integer);
drop function if exists public.login_succeeded(text);

create or replace function public.login_failed(p_email text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  e text := lower(trim(p_email));
  max_tries constant integer := 5;
  window_minutes constant integer := 15;
  r app.login_attempts;
begin
  if e = '' or length(e) > 254 then return 0; end if;
  insert into app.login_attempts as a (email, failed, first_failed_at)
  values (e, 1, now())
  on conflict (email) do update set
    failed = case when a.first_failed_at < now() - make_interval(mins => window_minutes)
                    or (a.locked_until is not null and a.locked_until <= now()) then 1 else a.failed + 1 end,
    first_failed_at = case when a.first_failed_at < now() - make_interval(mins => window_minutes)
                    or (a.locked_until is not null and a.locked_until <= now()) then now() else a.first_failed_at end,
    locked_until = case when a.locked_until is not null and a.locked_until <= now() then null else a.locked_until end
  returning * into r;

  if r.failed >= max_tries and r.locked_until is null then
    update app.login_attempts set locked_until = now() + make_interval(mins => window_minutes) where email = e;
  end if;
  return public.login_locked_seconds(e);
end $$;

-- clears the counter for the signed-in user's own email only
create or replace function public.login_succeeded() returns void
language sql security definer set search_path = '' as $$
  delete from app.login_attempts where email = lower((select email from auth.users where id = auth.uid()))
$$;

revoke all on function public.login_locked_seconds(text), public.login_failed(text), public.login_succeeded() from public;
grant execute on function public.login_locked_seconds(text), public.login_failed(text) to anon, authenticated, service_role;
grant execute on function public.login_succeeded() to authenticated, service_role;
