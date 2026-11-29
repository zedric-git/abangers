-- Abangers — Migration 0020: bookings (S3-10.1, #127)
--
-- WHY: a renter confirms a simulated booking/reservation for a room
-- directly from a listing (S3-10, #32). Each booking is one row here
-- (always 1 room per booking). Deleting a listing or a renter's profile
-- deletes their bookings (on delete cascade).
-- Plan: https://github.com/zedric-git/abangers/issues/127#issuecomment-7225788546
--
-- DECISIONS
--   1. Always 1 room per booking.
--   2. One active booking per renter per listing (unique index
--      bookings_one_per_renter_listing -> 23505).
--   3. No updates or cancellations in Sprint 3 (no UPDATE policy/grant,
--      no 'completed' status).
--
-- ERRORS THE APP WILL SEE (for #129):
--   42501  not allowed: not a renter, someone else as renter, listing is
--          fully occupied (RLS policy), out of rooms (trigger raises
--          "no rooms left on listing …"), or anonymous caller. #129 can
--          tell "this listing is full" from "not allowed" by that message.
--   23505  renter already has a booking for this listing
--          (bookings_one_per_renter_listing)
--   23514  CHECK rule failed (bookings_status_check)
--
-- SAFE TO RE-RUN: "if not exists" for the table and indexes, "create or
-- replace" for the trigger function, triggers/policies dropped "if exists"
-- before creation, and revoke/grant end up identical.


-- ── 1. The table ────────────────────────────────────────────────────
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  renter_id uuid not null references public.profiles (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  status text not null default 'confirmed',
  created_at timestamptz not null default now(),

  constraint bookings_status_check check (status in ('confirmed'))
);


-- ── 2. Indexes ──────────────────────────────────────────────────────
-- One booking per renter per listing (23505).
create unique index if not exists bookings_one_per_renter_listing
  on public.bookings (renter_id, listing_id);

-- For landlord reads (Renter Management, #284) and cascade deletes.
create index if not exists bookings_listing_id_idx
  on public.bookings (listing_id);


-- ── 3. Atomic room-count trigger ────────────────────────────────────
-- Renters cannot update listings directly (0007), so a security definer
-- trigger decrements available_rooms and sets availability_status to
-- 'fully_occupied' at 0 in a single atomic UPDATE. The trigger runs
-- before the insert policy: a refused booking takes the room count back
-- with it, and the policy sees the listing as it was before the trigger,
-- which is why the last room can be booked.
create or replace function public.decrement_listing_rooms_on_booking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Inside a security definer function, current_user is the owner
  -- (postgres), so auth.uid() is null safely detects seed/SQL-editor
  -- runs while anon has no insert grant on bookings.
  if auth.uid() is null then
    return new;
  end if;

  update public.listings
  set
    available_rooms = available_rooms - 1,
    availability_status = case
      when available_rooms - 1 <= 0 then 'fully_occupied'
      else availability_status
    end
  where id = new.listing_id
    and available_rooms > 0;

  if not found then
    raise exception 'no rooms left on listing %', new.listing_id
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists bookings_decrement_listing_rooms on public.bookings;
create trigger bookings_decrement_listing_rooms
  before insert on public.bookings
  for each row execute function public.decrement_listing_rooms_on_booking();


-- ── 4. Row Level Security ───────────────────────────────────────────
alter table public.bookings enable row level security;

-- Read: a renter sees their own bookings, and a landlord sees bookings
-- for their own listings (#284).
drop policy if exists "renters can read their own bookings"
  on public.bookings;
create policy "renters can read their own bookings"
  on public.bookings for select
  to authenticated
  using (renter_id = auth.uid());

drop policy if exists "landlords can read bookings for their listings"
  on public.bookings;
create policy "landlords can read bookings for their listings"
  on public.bookings for select
  to authenticated
  using (
    exists (
      select 1 from public.listings
      where listings.id = bookings.listing_id
        and listings.landlord_id = auth.uid()
    )
  );

-- Insert: only a renter, only for themselves, and only on a listing that
-- is not fully_occupied.
drop policy if exists "renters can create bookings"
  on public.bookings;
create policy "renters can create bookings"
  on public.bookings for insert
  to authenticated
  with check (
    renter_id = auth.uid()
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


-- ── 5. Grants ───────────────────────────────────────────────────────
revoke all on public.bookings from anon, authenticated;
grant select, insert on public.bookings to authenticated;
