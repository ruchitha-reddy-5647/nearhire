-- NearHire database setup.
-- Paste ALL of this into Supabase -> SQL Editor -> New query, then click Run. Run it once.

-- 1. Tables -------------------------------------------------------------
create table if not exists profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null,
  role text not null check (role in ('customer','worker'))
);

create table if not exists workers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade,   -- empty for sample workers
  name text not null,
  sector text not null,
  skills text[] not null default '{}',
  rate int not null,                 -- expected wage, Rs per hour
  experience int default 0,
  languages text,
  lat double precision not null,
  lng double precision not null,
  rating numeric default 0,
  jobs int default 0,
  verified boolean default false
);

create table if not exists bookings (
  id bigint generated always as identity primary key,
  customer_id uuid not null default auth.uid() references auth.users,
  customer_name text,
  worker_id uuid not null references workers on delete cascade,
  date date not null,
  slot text not null check (slot in ('morning','afternoon','evening')),
  hours int not null check (hours between 1 and 12),
  offer int not null check (offer >= 50),     -- Rs per hour offered
  skill text,
  note text,
  status text not null default 'pending'
    check (status in ('pending','accepted','declined','cancelled')),
  created_at timestamptz default now()
);

-- A worker can never have two active bookings in the same slot (stops double booking)
create unique index if not exists one_booking_per_slot
  on bookings (worker_id, date, slot) where status in ('pending','accepted');

-- 2. Security: who can see / change what ---------------------------------
alter table profiles enable row level security;
alter table workers  enable row level security;
alter table bookings enable row level security;

create policy "read profiles"   on profiles for select to authenticated using (true);
create policy "create own profile" on profiles for insert to authenticated with check (id = auth.uid());

create policy "anyone reads workers" on workers for select using (true);
create policy "add own worker profile" on workers for insert to authenticated with check (user_id = auth.uid());
create policy "edit own worker profile" on workers for update to authenticated using (user_id = auth.uid());

create policy "see my bookings" on bookings for select to authenticated using (
  customer_id = auth.uid()
  or exists (select 1 from workers w where w.id = worker_id and w.user_id = auth.uid()));
create policy "customers create bookings" on bookings for insert to authenticated with check (customer_id = auth.uid());
create policy "both sides update status" on bookings for update to authenticated using (
  customer_id = auth.uid()
  or exists (select 1 from workers w where w.id = worker_id and w.user_id = auth.uid()));

-- Which slots are taken (no private details), so customers see who is free
create or replace function taken_slots()
returns table (worker_id uuid, date date, slot text)
language sql security definer set search_path = public as $$
  select worker_id, date, slot from bookings
  where status in ('pending','accepted') and date >= current_date
$$;
grant execute on function taken_slots() to anon, authenticated;

-- Table permissions (newer Supabase projects need these)
grant usage on schema public to anon, authenticated;
grant select on public.workers to anon;
grant select, insert, update on public.profiles, public.workers, public.bookings to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- 3. Live updates for bookings ------------------------------------------
alter publication supabase_realtime add table bookings;

-- 4. Sample workers around Madhapur, Hyderabad --------------------------
insert into workers (name, sector, skills, rate, experience, languages, rating, jobs, verified, lat, lng)
select v.name, v.sector, v.skills, v.rate, v.exp, v.lang, v.rating, v.jobs, (v.i % 3 <> 1),
       17.4486 + v.d / 111 * sin(v.i * 2.4),
       78.3908 + v.d / (111 * cos(radians(17.4486))) * cos(v.i * 2.4)
from (values
 (0,'Ravi Kumar','Electrician',array['House wiring','Fan & light fitting','MCB / switchboard'],260,1.2,4.8,312,9,'Telugu, Hindi'),
 (1,'Salma Begum','Cleaning',array['Deep cleaning','Kitchen cleaning','Bathroom cleaning'],180,0.8,4.9,540,6,'Urdu, Telugu'),
 (3,'Anil Reddy','Carpenter',array['Furniture repair','Modular kitchen','Door & lock fitting'],320,3.1,4.7,260,14,'Telugu, English'),
 (4,'Lakshmi Devi','Cook',array['South Indian','North Indian','Party cooking'],220,1.9,4.8,410,8,'Telugu, Tamil'),
 (5,'Imran Shaikh','AC technician',array['AC servicing','Gas refill','Installation'],350,4.2,4.5,175,7,'Hindi, Urdu'),
 (6,'Venkatesh N','Painter',array['Interior painting','Texture walls','Waterproofing'],230,5.6,4.4,132,12,'Telugu, Kannada'),
 (7,'Raju Naik','Mason',array['Brickwork','Tiling','Plastering'],210,6.3,4.6,220,15,'Telugu, Hindi'),
 (8,'Priya Sharma','Gardener',array['Lawn care','Plant care','Terrace garden'],170,2.8,4.7,96,5,'Hindi, English'),
 (9,'Mohan Lal','Driver',array['Car driving','Outstation trips','Airport drop'],200,3.7,4.6,380,10,'Hindi, Telugu'),
 (10,'Kiran Goud','Welder',array['Gate & grill work','Arc welding','Fabrication'],300,7.9,4.3,88,9,'Telugu'),
 (11,'Farhan Ali','Electrician',array['Inverter setup','House wiring','CCTV fitting'],290,4.9,4.7,150,6,'Urdu, Hindi, English'),
 (12,'Sunita Bai','Cleaning',array['Sofa cleaning','Deep cleaning','Move-out cleaning'],200,3.3,4.5,265,4,'Hindi, Marathi'),
 (13,'Ganesh P','Plumber',array['Bathroom fitting','Water tank cleaning','Leak repair'],220,8.6,4.4,140,8,'Telugu'),
 (14,'Joseph Thomas','Carpenter',array['Wardrobes','Polishing','Furniture repair'],340,9.4,4.9,305,18,'Malayalam, English'),
 (15,'Srinivas Rao','Painter',array['Exterior painting','Interior painting','Wood polish'],250,11.2,4.6,190,13,'Telugu, English'),
 (16,'Bhavani K','Cook',array['Tiffin & breakfast','Diet meals','South Indian'],190,0.6,4.7,233,7,'Telugu'),
 (17,'Arjun Singh','Mason',array['Tiling','Granite fitting','Repair work'],240,12.8,4.5,118,10,'Hindi, Punjabi'),
 (18,'Nagaraju M','AC technician',array['AC servicing','Fridge repair','Washing machine'],280,2.1,4.4,160,6,'Telugu, Hindi'),
 (19,'Deepa R','Gardener',array['Landscaping','Plant care','Pest control (organic)'],210,6.8,4.8,74,9,'Telugu, Kannada')
) as v(i, name, sector, skills, rate, d, rating, jobs, exp, lang);
-- (Suresh the plumber is left out on purpose: you will sign up as him in the demo.)