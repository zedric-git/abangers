-- Abangers — Migration 0028: booking stages (S3-13.3, #362)
--
-- WHY: replaces the single 'confirmed' status from 0020 with the four
-- booking stages:
--   reserved   renter clicked Confirm Reservation (new default; -1 room)
--   active     landlord confirmed move-in (room count unchanged)
--   cancelled  cancelled before move-in (+1 room)
--   completed  stay ended (+1 room)
--
-- TRANSITIONS ALLOWED (checked by check_booking_status_change):
--   listing's landlord:  reserved -> active | cancelled
--                        active   -> completed
--   booking's renter:    reserved -> cancelled
--   cancelled and completed are final; anything else raises 42501.
--
-- SAFE TO RE-RUN: drops constraints/indexes/policies/triggers "if exists"
-- before creating them, and updates only remaining 'confirmed' rows.


-- ── 1. Booking status CHECK & default ────────────────────────────────
alter table public.bookings
  drop constraint if exists bookings_status_check;

update public.bookings
set status = 'reserved'
where status = 'confirmed';

alter table public.bookings
  add constraint bookings_status_check
    check (status in ('reserved', 'active', 'cancelled', 'completed')),
  alter column status set default 'reserved';


-- ── 2. Partial unique index (one active/reserved booking per listing) ─
-- Keep the exact index name so createBooking (#129) continues to map
-- 23505 to "already_booked". Cancelled and completed bookings no longer
-- block a renter from reserving the same listing again.
drop index if exists public.bookings_one_per_renter_listing;
create unique index bookings_one_per_renter_listing
  on public.bookings (renter_id, listing_id)
  where status in ('reserved', 'active');


-- ── 3. Status-change trigger (runs as caller, NOT security definer) ──
-- Must run as the caller so current_user identifies app requests
-- ('authenticated' / 'anon') vs SQL editor / seed.sql runs.
create or replace function public.check_booking_status_change()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  listing_landlord_id uuid;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  select listings.landlord_id
  into listing_landlord_id
  from public.listings
  where listings.id = old.listing_id;

  if caller = listing_landlord_id
     and old.status = 'reserved'
     and new.status in ('active', 'cancelled') then
    return new;
  end if;

  if caller = listing_landlord_id
     and old.status = 'active'
     and new.status = 'completed' then
    return new;
  end if;

  if caller = old.renter_id
     and old.status = 'reserved'
     and new.status = 'cancelled' then
    return new;
  end if;

  raise exception 'a booking can''t change from % to % (see 0028)',
    old.status, new.status
    using errcode = '42501'; -- insufficient_privilege, same as RLS
end;
$$;

drop trigger if exists bookings_check_status_change on public.bookings;
create trigger bookings_check_status_change
  before update on public.bookings
  for each row execute function public.check_booking_status_change();


-- ── 4. Give the room back on cancelled / completed ───────────────────
-- Renters cannot update listings directly (0007), and landlords should
-- rely on the same atomic database transition. Increments available_rooms
-- up to total_rooms (when set) and flips 'fully_occupied' to 'almost_full'.
-- Skips when auth.uid() is null (seed.sql / SQL editor runs).
create or replace function public.increment_listing_rooms_on_booking_end()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return null;
  end if;

  if old.status is not distinct from new.status
     or new.status not in ('cancelled', 'completed') then
    return null;
  end if;

  update public.listings
  set
    available_rooms = case
      when total_rooms is not null then least(available_rooms + 1, total_rooms)
      else available_rooms + 1
    end,
    availability_status = case
      when availability_status = 'fully_occupied' then 'almost_full'
      else availability_status
    end
  where id = new.listing_id;

  return null;
end;
$$;

drop trigger if exists bookings_increment_listing_rooms on public.bookings;
create trigger bookings_increment_listing_rooms
  after update on public.bookings
  for each row execute function public.increment_listing_rooms_on_booking_end();


-- ── 5. RLS policies & column-scoped update grant ──────────────────────
-- Insert: keep 0020's renter/listing checks and require status = 'reserved'
-- so renters cannot insert directly as active, cancelled, or completed.
drop policy if exists "renters can create bookings"
  on public.bookings;
create policy "renters can create bookings"
  on public.bookings for insert
  to authenticated
  with check (
    renter_id = auth.uid()
    and status = 'reserved'
    and exists (
      select 1 from public.profiles
      where profiles.id = auth.uid()
        and profiles.role = 'renter'
    )
    and exists (
      select 1 from public.listings
      where listings.id = bookings.listing_id
        and listings.availability_status <> 'fully_occupied'
    )
  );

drop policy if exists "renters can cancel their own reserved bookings"
  on public.bookings;
create policy "renters can cancel their own reserved bookings"
  on public.bookings for update
  to authenticated
  using (
    renter_id = auth.uid()
    and exists (
      select 1 from public.profiles
      where profiles.id = auth.uid()
        and profiles.role = 'renter'
    )
  )
  with check (
    renter_id = auth.uid()
    and exists (
      select 1 from public.profiles
      where profiles.id = auth.uid()
        and profiles.role = 'renter'
    )
  );

drop policy if exists "landlords can update bookings for their listings"
  on public.bookings;
create policy "landlords can update bookings for their listings"
  on public.bookings for update
  to authenticated
  using (
    exists (
      select 1 from public.listings
      where listings.id = bookings.listing_id
        and listings.landlord_id = auth.uid()
    )
    and exists (
      select 1 from public.profiles
      where profiles.id = auth.uid()
        and profiles.role = 'landlord'
    )
  )
  with check (
    exists (
      select 1 from public.listings
      where listings.id = bookings.listing_id
        and listings.landlord_id = auth.uid()
    )
    and exists (
      select 1 from public.profiles
      where profiles.id = auth.uid()
        and profiles.role = 'landlord'
    )
  );

revoke update on public.bookings from anon, authenticated;
grant update (status) on public.bookings to authenticated;
