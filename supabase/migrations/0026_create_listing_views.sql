-- Abangers — Migration 0026: Create listing_views table and RLS (S3-12 #279, #280)
--
-- WHY: Landlords need real engagement counts for their listings (#279).
-- Each signed-in renter is counted at most once per listing via the unique
-- constraint on (listing_id, viewer_id). Only the listing's owning landlord
-- can read view rows for their listings; only signed-in renters can insert
-- a view for themselves.
--
-- NOTE FOR CALLERS: Renters can INSERT but cannot SELECT from listing_views,
-- so recording a view must NOT chain .select() (or Postgres checks the new
-- row against the landlord-only SELECT policy and refuses with 42501).
--
-- SAFE TO RE-RUN: create table/index if not exists, drop policy if exists.

-- ── 1. Create listing_views table and index ───────────────────────────
create table if not exists public.listing_views (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint listing_views_unique_viewer unique (listing_id, viewer_id)
);

create index if not exists listing_views_listing_id_idx
  on public.listing_views (listing_id);

-- ── 2. Row Level Security ─────────────────────────────────────────────
alter table public.listing_views enable row level security;

drop policy if exists "landlords can view stats for own listings" on public.listing_views;
create policy "landlords can view stats for own listings"
  on public.listing_views for select
  to authenticated
  using (
    exists (
      select 1
      from public.listings
      where listings.id = listing_views.listing_id
        and listings.landlord_id = auth.uid()
    )
  );

drop policy if exists "renters can record a listing view" on public.listing_views;
create policy "renters can record a listing view"
  on public.listing_views for insert
  to authenticated
  with check (
    auth.uid() = viewer_id
    and exists (
      select 1
      from public.profiles
      where id = auth.uid()
        and role = 'renter'
    )
  );

-- ── 3. Explicit Grants (Rule 1) ───────────────────────────────────────
-- Only authenticated users get select/insert (enforced by RLS above).
-- Unauthenticated callers (anon) have no grants and fail with 42501.
grant select, insert on table public.listing_views to authenticated;
