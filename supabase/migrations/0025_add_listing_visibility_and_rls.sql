-- Abangers — Migration 0025: Add listing visibility and RLS (S3-11 #275, #276, #251)
--
-- WHY: Landlords need to archive listings they are not currently renting out
-- (#275) and restore them later without deletion, and save unfinished listings
-- as drafts (#251). Both use one new 'visibility' column with values:
-- 'published', 'draft', 'archived'. Existing listings start as 'published'.
--
-- RLS SELECT POLICY: 0001's "listings are viewable by everyone" allowed anyone
-- to read all listings. This migration replaces it with two role-scoped policies:
-- - anon (guests): can read only published listings (visibility = 'published').
--   Splitting anon out keeps landlord_id out of anon's USING clause, respecting
--   migration 0024's column grants (anon has no SELECT grant on landlord_id).
-- - authenticated (signed-in users): can read published listings, plus any draft
--   or archived listings they own (auth.uid() = landlord_id).
--
-- GUEST COLUMN GRANT: Migration 0024 restricted anon to specific column grants.
-- The browse query (loadBrowsableListings in src/lib/public-listings.ts) selects
-- PUBLIC_LISTING_COLUMNS and filters .eq('visibility', 'published') so signed-in
-- landlords don't see their own unpublished listings on /listings. Because guests
-- run that same query, anon needs SELECT on visibility (added to
-- PUBLIC_LISTING_COLUMNS and ListingPreview per AGENTS.md).
--
-- SAFE TO RE-RUN: add column if not exists, drop policy/constraint if exists.

-- ── 1. Add visibility column, check constraint and index ──────────────
alter table public.listings
  add column if not exists visibility text not null default 'published';

alter table public.listings
  drop constraint if exists listings_visibility_check;

alter table public.listings
  add constraint listings_visibility_check
  check (visibility in ('published', 'draft', 'archived'));

create index if not exists listings_visibility_idx
  on public.listings (visibility);

-- ── 2. RLS SELECT Policies ────────────────────────────────────────────
drop policy if exists "listings are viewable by everyone" on public.listings;
drop policy if exists "published listings are viewable by everyone, others only by owner" on public.listings;
drop policy if exists "published listings are viewable by guests" on public.listings;
drop policy if exists "published listings are viewable by signed-in users, others only by owner" on public.listings;

create policy "published listings are viewable by guests"
  on public.listings for select
  to anon
  using (visibility = 'published');

create policy "published listings are viewable by signed-in users, others only by owner"
  on public.listings for select
  to authenticated
  using (
    visibility = 'published'
    or auth.uid() = landlord_id
  );

-- ── 3. Column grant for anon ──────────────────────────────────────────
-- Needed by the browse query (loadBrowsableListings selects PUBLIC_LISTING_COLUMNS
-- and filters .eq('visibility', 'published') for both guests and signed-in users).
grant select (visibility) on public.listings to anon;
