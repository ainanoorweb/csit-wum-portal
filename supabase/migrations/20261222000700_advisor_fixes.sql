-- Fixes from the Supabase security advisor.
-- 1. Supabase gives new functions in "public" to anon and authenticated by default, so
--    revoking from PUBLIC is not enough. Only signed-in users may clear their own lock.
revoke execute on function public.login_succeeded() from anon;
-- 2. app.uid() was never used and had no fixed search_path.
drop function if exists app.uid();
