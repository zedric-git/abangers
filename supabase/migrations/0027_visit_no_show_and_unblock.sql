-- Add the 'no_show' visit status, disallow confirming a pending visit
-- whose time has passed, and stop passed pending/confirmed requests from
-- blocking a renter from requesting a new visit to the same listing (#327).

-- ── 1. Allow 'no_show' in status_is_known ───────────────────────────
alter table public.visit_requests
  drop constraint if exists status_is_known,
  add constraint status_is_known check (
    status in (
      'pending',
      'confirmed',
      'declined',
      'cancelled',
      'completed',
      'no_show'
    )
  );


-- ── 2. Update status-change trigger (replaces 0018's function) ───────
-- Allowed transitions:
--   the listing's landlord:
--     pending   -> confirmed (only before the visit starts)
--     pending   -> declined  (anytime)
--     confirmed -> completed or no_show (once the visit has started)
--   the renter:
--     pending or confirmed -> cancelled (only before the visit starts)
--
-- declined, cancelled, completed and no_show are final. Anything else
-- fails with 42501. Seed/SQL editor runs skip this check.
create or replace function public.check_visit_request_status_change()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  has_started boolean;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  -- Philippine time, like everything about slots (0017's header).
  has_started :=
    (old.visit_date + old.start_time) <= (now() at time zone 'Asia/Manila');

  if caller = old.landlord_id
     and old.status = 'pending'
     and new.status = 'confirmed'
     and not has_started then
    return new;
  end if;

  if caller = old.landlord_id
     and old.status = 'pending'
     and new.status = 'declined' then
    return new;
  end if;

  if caller = old.landlord_id
     and old.status = 'confirmed'
     and new.status in ('completed', 'no_show')
     and has_started then
    return new;
  end if;

  if caller = old.renter_id
     and old.status in ('pending', 'confirmed')
     and new.status = 'cancelled'
     and not has_started then
    return new;
  end if;

  raise exception 'a visit request can''t change from % to % (see 0017, 0018 and 0027)',
    old.status, new.status
    using errcode = '42501'; -- insufficient_privilege, same as RLS
end;
$$;


-- ── 3. Replace per-listing unique index with time-aware trigger ──────
-- Postgres partial indexes only accept immutable predicates, so
-- visit_requests_one_active_request_per_listing can't ignore passed
-- requests. Drop it and enforce the rule in a BEFORE INSERT trigger
-- using an advisory lock and raising 23505 with the same index name.
drop index if exists public.visit_requests_one_active_request_per_listing;

create or replace function public.check_visit_request_active_per_listing()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if new.status not in ('pending', 'confirmed') then
    return new;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.renter_id::text || new.listing_id::text, 0)
  );

  if exists (
    select 1
    from public.visit_requests as vr
    where vr.renter_id = new.renter_id
      and vr.listing_id = new.listing_id
      and vr.status in ('pending', 'confirmed')
      and (vr.visit_date + vr.start_time) > (now() at time zone 'Asia/Manila')
  ) then
    raise exception
      'duplicate key value violates unique constraint "visit_requests_one_active_request_per_listing"'
      using errcode = 'unique_violation';
  end if;

  return new;
end;
$$;

drop trigger if exists visit_requests_check_active_per_listing on public.visit_requests;
create trigger visit_requests_check_active_per_listing
  before insert on public.visit_requests
  for each row
  execute function public.check_visit_request_active_per_listing();
