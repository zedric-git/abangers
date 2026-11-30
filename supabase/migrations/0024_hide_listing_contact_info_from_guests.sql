-- Abangers — Migration 0024: hide listings.contact_info from guests (#338)
--
-- PROBLEM: the app keeps landlords' contact details for signed-in users
-- (#19): its queries for guests leave contact_info out
-- (PUBLIC_LISTING_COLUMNS in src/lib/public-listings.ts). The database
-- didn't: 0001's "listings are viewable by everyone" policy lets anon
-- read every row, and 0002 granted anon select on the whole table. So a
-- request with just the anon key, and no account, could read every
-- landlord's contact_info through the API, whatever columns the app
-- itself asked for.
--
-- FIX: anon keeps every row (the policy doesn't change) but can read only
-- the columns in PUBLIC_LISTING_COLUMNS, granted one by one. Postgres
-- checks column grants on every query, so a guest who asks for
-- contact_info, or for * (which includes it), gets 42501 "permission
-- denied for table listings". landlord_id and updated_at aren't granted
-- either: no guest page reads them.
-- Signed-in users (authenticated) keep 0002's select on the whole table,
-- so the pages that select * for them don't change.
--
-- A COLUMN ADDED LATER: a column grant doesn't cover columns added
-- afterwards, so a new column starts out hidden from guests. If guests
-- should see it, the migration that adds it grants it the same way,
--   grant select (<column>) on public.listings to anon;
-- and the column goes into PUBLIC_LISTING_COLUMNS and ListingPreview
-- (src/types/listing.ts). Never grant select on the whole table to anon
-- again: that gives contact_info back. AGENTS.md has the same rule.
--
-- SAFE TO RE-RUN: revoking select on the table also revokes anon's
-- column grants, so the grant below always starts from nothing.

revoke select on public.listings from anon;

-- The same columns, in the same order, as PUBLIC_LISTING_COLUMNS.
-- rls-listings.db.test.ts selects that list as a guest, so a column added
-- to it without a grant here fails CI.
grant select (
  id,
  title,
  monthly_rent,
  available_rooms,
  total_rooms,
  property_type,
  occupancy_type,
  allowed_gender,
  address,
  city,
  description,
  cover_image,
  images,
  availability_status,
  amenities,
  utilities,
  room_features,
  bathroom_features,
  kitchen_features,
  laundry_features,
  safety_features,
  house_rules,
  latitude,
  longitude,
  created_at
) on public.listings to anon;
