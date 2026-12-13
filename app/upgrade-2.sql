-- NearHire upgrade 2: job location on the map + worker live location (trip tracking).
-- Run ONCE in Supabase -> SQL Editor -> New query -> Run. (Nothing is deleted.)

alter table bookings add column if not exists job_lat double precision;   -- where the work is
alter table bookings add column if not exists job_lng double precision;
alter table bookings add column if not exists job_address text;           -- house no., street, landmark
alter table bookings add column if not exists worker_lat double precision; -- worker's live position during a trip
alter table bookings add column if not exists worker_lng double precision;
alter table bookings add column if not exists worker_loc_at timestamptz;   -- when that position was sent
alter table bookings add column if not exists tracking boolean not null default false; -- worker is on the way

-- Only the customer and the worker of a booking can see these (the existing security rules on bookings apply).
