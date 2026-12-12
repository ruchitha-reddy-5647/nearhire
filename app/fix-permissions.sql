-- Run this ONCE in Supabase -> SQL Editor -> New query -> Run.
-- It lets the app read and write the tables (the security rules in setup.sql still apply).
grant usage on schema public to anon, authenticated;
grant select on public.workers to anon;
grant select, insert, update on public.profiles, public.workers, public.bookings to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.taken_slots() to anon, authenticated;
