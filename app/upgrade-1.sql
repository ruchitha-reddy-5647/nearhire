-- NearHire upgrade 1: counter-offers, job completion + ratings, private phone numbers.
-- Run ONCE in Supabase -> SQL Editor -> New query -> Run.

-- 1. New booking states and columns -------------------------------------
alter table bookings drop constraint if exists bookings_status_check;
alter table bookings add constraint bookings_status_check
  check (status in ('pending','countered','accepted','declined','cancelled','completed'));
alter table bookings add column if not exists counter_offer int check (counter_offer >= 50);
alter table bookings add column if not exists stars int check (stars between 1 and 5);
alter table bookings add column if not exists review text;

-- A slot with a counter-offer on it is still taken
drop index if exists one_booking_per_slot;
create unique index one_booking_per_slot on bookings (worker_id, date, slot)
  where status in ('pending','countered','accepted');

create or replace function taken_slots()
returns table (worker_id uuid, date date, slot text)
language sql security definer set search_path = public as $$
  select worker_id, date, slot from bookings
  where status in ('pending','countered','accepted') and date >= current_date
$$;
grant execute on function taken_slots() to anon, authenticated;

-- 2. Phone numbers: private, only shared after a booking is confirmed -----
create table if not exists phones (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  phone text not null
);
alter table phones enable row level security;
create policy "read own phone"   on phones for select to authenticated using (user_id = auth.uid());
create policy "add own phone"    on phones for insert to authenticated with check (user_id = auth.uid());
create policy "change own phone" on phones for update to authenticated using (user_id = auth.uid());
grant select, insert, update on phones to authenticated;

-- Returns the OTHER person's phone for a confirmed booking you are part of
create or replace function booking_contact(bid bigint)
returns text language sql security definer set search_path = public as $$
  select p.phone
  from bookings b
  join workers w on w.id = b.worker_id
  join phones p on p.user_id = case when b.customer_id = auth.uid() then w.user_id else b.customer_id end
  where b.id = bid
    and b.status in ('accepted','completed')
    and (b.customer_id = auth.uid() or w.user_id = auth.uid())
$$;
grant execute on function booking_contact(bigint) to authenticated;

-- 3. Customer marks the job done and rates the worker ---------------------
create or replace function rate_booking(bid bigint, s int, r text)
returns void language plpgsql security definer set search_path = public as $$
declare wid uuid;
begin
  if s < 1 or s > 5 then raise exception 'Rating must be 1 to 5 stars'; end if;
  update bookings set stars = s, review = left(coalesce(r, ''), 300), status = 'completed'
   where id = bid and customer_id = auth.uid() and status = 'accepted'
   returning worker_id into wid;
  if wid is null then raise exception 'Only a confirmed booking of yours can be rated'; end if;
  update workers
     set rating = round(((coalesce(rating, 0) * coalesce(jobs, 0)) + s)::numeric / (coalesce(jobs, 0) + 1), 1),
         jobs = coalesce(jobs, 0) + 1
   where id = wid;
end $$;
grant execute on function rate_booking(bigint, int, text) to authenticated;
