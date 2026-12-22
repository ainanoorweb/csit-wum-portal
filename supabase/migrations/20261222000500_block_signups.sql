-- No public sign-up. Only an admin creates accounts.
-- Supabase's "Allow new users to sign up" setting should be off; this is a second lock in
-- the database, in case that setting is ever turned on. A new login user is accepted only
-- if the admin marked it with app_metadata.portal_invited = true. app_metadata can be set
-- only with the secret key (Admin API) or SQL, never by someone signing up from a browser.

create or replace function app.only_invited_users() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.raw_app_meta_data ->> 'portal_invited', '') <> 'true' then
    raise exception 'Sign-up is closed. Accounts are created by the department.' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger only_invited_users before insert on auth.users
  for each row execute function app.only_invited_users();

-- mark the accounts that already exist (created by the admin before this rule)
update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"portal_invited": true}'::jsonb
where id in (select user_id from public.profiles);
