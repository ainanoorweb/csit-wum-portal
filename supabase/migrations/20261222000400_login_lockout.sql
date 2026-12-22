-- Lock out repeated failed logins.
-- 5 failed tries within 15 minutes locks that email for 15 minutes.
-- The table sits in the private "app" schema; only the server (service_role) can call these.

create table app.login_attempts (
  email           text primary key,
  failed          integer not null default 0,
  first_failed_at timestamptz,
  locked_until    timestamptz
);
alter table app.login_attempts enable row level security; -- no policies: nobody but the owner

-- seconds the email is still locked for (0 = not locked)
create or replace function public.login_locked_seconds(p_email text) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(greatest(0, ceil(extract(epoch from (locked_until - now()))))::int, 0)
  from (select (select locked_until from app.login_attempts where email = lower(trim(p_email))) as locked_until) x
$$;

-- record a failed try; returns seconds locked (0 if not locked yet)
create or replace function public.login_failed(p_email text, p_max integer default 5, p_window_minutes integer default 15)
returns integer
language plpgsql security definer set search_path = '' as $$
declare e text := lower(trim(p_email)); r app.login_attempts;
begin
  insert into app.login_attempts as a (email, failed, first_failed_at)
  values (e, 1, now())
  on conflict (email) do update set
    failed = case when a.first_failed_at < now() - make_interval(mins => p_window_minutes)
                    or (a.locked_until is not null and a.locked_until <= now()) then 1 else a.failed + 1 end,
    first_failed_at = case when a.first_failed_at < now() - make_interval(mins => p_window_minutes)
                    or (a.locked_until is not null and a.locked_until <= now()) then now() else a.first_failed_at end,
    locked_until = case when a.locked_until is not null and a.locked_until <= now() then null else a.locked_until end
  returning * into r;

  if r.failed >= p_max and r.locked_until is null then
    update app.login_attempts set locked_until = now() + make_interval(mins => p_window_minutes) where email = e;
  end if;
  return public.login_locked_seconds(e);
end $$;

-- a successful login clears the counter
create or replace function public.login_succeeded(p_email text) returns void
language sql security definer set search_path = '' as $$
  delete from app.login_attempts where email = lower(trim(p_email))
$$;

revoke all on function public.login_locked_seconds(text), public.login_failed(text, integer, integer), public.login_succeeded(text)
  from public, anon, authenticated;
grant execute on function public.login_locked_seconds(text), public.login_failed(text, integer, integer), public.login_succeeded(text)
  to service_role;
