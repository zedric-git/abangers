-- Abangers — Migration 0029: booking bills (S3-18.1, #383)
--
-- WHY: lets a landlord record what the tenant of one of their bookings
-- owes (rent, utilities, deposit, advance) and whether it has been paid
-- (S3-18, #382). Money changes hands outside the app; this is a ledger
-- row per bill.
-- Plan: https://github.com/zedric-git/abangers/issues/383#issuecomment-7577466172
--
-- DECISIONS
--   1. Overdue is NOT stored: an unpaid bill whose due_date < today on the
--      Philippine clock (now() at time zone 'Asia/Manila') is overdue,
--      computed the same way in app code.
--   2. Wrong bills are voided, never deleted (no DELETE policy/grant).
--   3. landlord_id and renter_id are derived from booking_id by a BEFORE
--      INSERT trigger running as the caller, so forged IDs are replaced
--      and a booking the caller can't read yields NULL parties and fails
--      the RLS insert check with 42501 (before NOT NULL).
--   4. New bills can only be added to 'reserved' or 'active' bookings,
--      starting as 'unpaid' with null payment fields. Existing bills on
--      a completed or cancelled booking stay editable/payable/voidable.
--   5. Transitions allowed on UPDATE (check_booking_bill_update):
--        unpaid -> unpaid  edit category, label, amount, due_date, note
--        unpaid -> paid    payment_method required; paid_at set by trigger
--        paid   -> unpaid  undo mark; trigger clears paid_at, method, ref
--        unpaid -> void    void is final
--      Paid bills cannot be edited; anything else raises 42501.
--
-- SAFE TO RE-RUN: "if not exists" for table and indexes, "create or
-- replace" for functions, triggers and policies dropped "if exists"
-- before creation, and revoke/grant end up identical.


-- ── 1. The table ────────────────────────────────────────────────────
create table if not exists public.booking_bills (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  landlord_id uuid not null references public.profiles (id) on delete cascade,
  renter_id uuid not null references public.profiles (id) on delete cascade,

  category text not null,
  label text not null,
  amount numeric(10, 2) not null,
  due_date date not null,
  note text,

  status text not null default 'unpaid',
  paid_at timestamptz,
  payment_method text,
  payment_reference text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint booking_bills_category_check check (
    category in (
      'rent',
      'electricity',
      'water',
      'internet',
      'deposit',
      'advance',
      'other'
    )
  ),
  constraint booking_bills_label_check check (
    btrim(label) <> '' and char_length(label) <= 80
  ),
  constraint booking_bills_amount_check check (
    amount > 0 and amount <= 1000000
  ),
  constraint booking_bills_note_check check (
    note is null or (btrim(note) <> '' and char_length(note) <= 300)
  ),
  constraint booking_bills_status_check check (
    status in ('unpaid', 'paid', 'void')
  ),
  constraint booking_bills_payment_method_check check (
    payment_method is null
    or payment_method in ('cash', 'gcash', 'bank_transfer', 'other')
  ),
  constraint booking_bills_payment_reference_check check (
    payment_reference is null
    or (
      btrim(payment_reference) <> ''
      and char_length(payment_reference) <= 60
    )
  ),
  constraint booking_bills_payment_fields_check check (
    (
      status = 'paid'
      and paid_at is not null
      and payment_method is not null
    )
    or (
      status <> 'paid'
      and paid_at is null
      and payment_method is null
      and payment_reference is null
    )
  )
);


-- ── 2. Indexes ──────────────────────────────────────────────────────
create index if not exists booking_bills_booking_id_idx
  on public.booking_bills (booking_id);

create index if not exists booking_bills_landlord_id_idx
  on public.booking_bills (landlord_id);

create index if not exists booking_bills_renter_id_idx
  on public.booking_bills (renter_id);


-- ── 3. Derive landlord_id and renter_id on insert ───────────────────
-- Runs as the caller (NOT security definer), so a booking the caller
-- cannot read (e.g. another landlord's booking) yields NULL and fails
-- the RLS WITH CHECK policy with 42501.
create or replace function public.set_booking_bill_parties()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_landlord_id uuid;
  v_renter_id uuid;
begin
  select listings.landlord_id, bookings.renter_id
  into v_landlord_id, v_renter_id
  from public.bookings
  join public.listings on listings.id = bookings.listing_id
  where bookings.id = new.booking_id;

  new.landlord_id := v_landlord_id;
  new.renter_id := v_renter_id;
  return new;
end;
$$;

drop trigger if exists booking_bills_set_parties on public.booking_bills;
create trigger booking_bills_set_parties
  before insert on public.booking_bills
  for each row execute function public.set_booking_bill_parties();


-- ── 4. Update transition & payment-field trigger ────────────────────
-- Runs as the caller so current_user distinguishes app requests
-- ('authenticated' / 'anon') from seed.sql / SQL editor runs.
create or replace function public.check_booking_bill_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  details_changed boolean;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if caller is distinct from old.landlord_id then
    raise exception 'only the bill''s landlord can update it (see 0029)'
      using errcode = '42501';
  end if;

  details_changed :=
    new.category is distinct from old.category
    or new.label is distinct from old.label
    or new.amount is distinct from old.amount
    or new.due_date is distinct from old.due_date
    or new.note is distinct from old.note;

  -- 1. Editing an unpaid bill (bill details only; payment fields stay null).
  if old.status = 'unpaid' and new.status = 'unpaid' then
    if new.paid_at is not null
       or new.payment_method is not null
       or new.payment_reference is not null then
      raise exception 'payment fields cannot be set on an unpaid bill (see 0029)'
        using errcode = '42501';
    end if;
    return new;
  end if;

  -- 2. Marking an unpaid bill as paid (trigger sets paid_at; details locked).
  if old.status = 'unpaid' and new.status = 'paid' then
    if details_changed then
      raise exception 'bill details cannot change while marking paid (see 0029)'
        using errcode = '42501';
    end if;
    new.paid_at := now();
    return new;
  end if;

  -- 3. Undoing a mistaken paid mark (trigger clears payment fields; details locked).
  if old.status = 'paid' and new.status = 'unpaid' then
    if details_changed then
      raise exception 'bill details cannot change while undoing payment (see 0029)'
        using errcode = '42501';
    end if;
    new.paid_at := null;
    new.payment_method := null;
    new.payment_reference := null;
    return new;
  end if;

  -- 4. Voiding an unpaid bill (details locked, payment fields must stay null).
  if old.status = 'unpaid' and new.status = 'void' then
    if details_changed
       or new.paid_at is not null
       or new.payment_method is not null
       or new.payment_reference is not null then
      raise exception 'invalid fields when voiding a bill (see 0029)'
        using errcode = '42501';
    end if;
    return new;
  end if;

  raise exception 'a booking bill can''t change from % to % (see 0029)',
    old.status, new.status
    using errcode = '42501';
end;
$$;

drop trigger if exists booking_bills_check_update on public.booking_bills;
create trigger booking_bills_check_update
  before update on public.booking_bills
  for each row execute function public.check_booking_bill_update();

drop trigger if exists booking_bills_set_updated_at on public.booking_bills;
create trigger booking_bills_set_updated_at
  before update on public.booking_bills
  for each row execute function public.set_updated_at();


-- ── 5. Row Level Security ───────────────────────────────────────────
alter table public.booking_bills enable row level security;

drop policy if exists "landlords can read bills for their bookings"
  on public.booking_bills;
create policy "landlords can read bills for their bookings"
  on public.booking_bills for select
  to authenticated
  using (landlord_id = auth.uid());

drop policy if exists "renters can read their own bills"
  on public.booking_bills;
create policy "renters can read their own bills"
  on public.booking_bills for select
  to authenticated
  using (renter_id = auth.uid());

drop policy if exists "landlords can create bills for active or reserved bookings"
  on public.booking_bills;
create policy "landlords can create bills for active or reserved bookings"
  on public.booking_bills for insert
  to authenticated
  with check (
    landlord_id = auth.uid()
    and status = 'unpaid'
    and paid_at is null
    and payment_method is null
    and payment_reference is null
    and exists (
      select 1 from public.profiles
      where profiles.id = auth.uid()
        and profiles.role = 'landlord'
    )
    and exists (
      select 1 from public.bookings
      join public.listings on listings.id = bookings.listing_id
      where bookings.id = booking_bills.booking_id
        and listings.landlord_id = auth.uid()
        and bookings.status in ('reserved', 'active')
    )
  );

drop policy if exists "landlords can update bills for their bookings"
  on public.booking_bills;
create policy "landlords can update bills for their bookings"
  on public.booking_bills for update
  to authenticated
  using (
    landlord_id = auth.uid()
    and exists (
      select 1 from public.profiles
      where profiles.id = auth.uid()
        and profiles.role = 'landlord'
    )
  )
  with check (
    landlord_id = auth.uid()
    and exists (
      select 1 from public.profiles
      where profiles.id = auth.uid()
        and profiles.role = 'landlord'
    )
  );

-- No delete policy: wrong bills are voided instead so the record stays.


-- ── 6. Grants ───────────────────────────────────────────────────────
revoke all on public.booking_bills from anon, authenticated;
grant select, insert on public.booking_bills to authenticated;
grant update (
  category,
  label,
  amount,
  due_date,
  note,
  status,
  payment_method,
  payment_reference
) on public.booking_bills to authenticated;
