-- Abangers — development seed data
--
-- Creates a fixed set of test accounts (3 landlords, 2 renters and an
-- admin) plus sample boarding house listings around Cebu City and visit
-- requests for them, so everyone on the team can log in and see
-- real-looking data right away.
--
-- NEEDS MIGRATIONS 0017, 0018, 0019 AND 0020 (visit requests,
-- availability and bookings, #107, #321, #104, #127) on the project.
--
-- HOW TO RUN
--   npm run db:seed              (runs this file against the linked project,
--                                 then supabase/seed-storage.mjs, which
--                                 uploads the seed verifications' sample
--                                 ID photos and the seed listings' sample
--                                 photo)
--   npx supabase db reset --linked   (wipes the DB, re-runs migrations, then
--                                     runs this file automatically; run
--                                     npm run db:seed afterwards for the
--                                     photos)
--
--   CI runs it too (.github/workflows/ci.yml, #258): twice on every PR,
--   on its throwaway Supabase (`supabase start` runs it once, then the
--   database job runs it again to check it's safe to re-run), and on the
--   shared project after every database merge (the apply-database job).
--
-- IDEMPOTENT: safe to run as many times as you like. Running it again
-- does NOT create duplicates — it brings the seed accounts and listings
-- back to exactly what's written below (resetting passwords, names,
-- roles, landlord profiles, verifications, listing details, visit
-- hours, visit requests and bookings). Anything NOT in this file (e.g. accounts you created by
-- signing up in the app) is left alone.
--
-- TEST ACCOUNTS — every account uses the same password: Abangers123!
--   landlord1@abangers.test   Liza Abellana     (landlord, verified)
--   landlord2@abangers.test   Ramon Cabahug     (landlord, NOT verified)
--   landlord3@abangers.test   Teresa Alcoseba   (landlord, verification
--                                                waiting for review)
--   renter1@abangers.test     Bea Lim           (renter)
--   renter2@abangers.test     Kyle Mendoza      (renter)
--   admin@abangers.test       Abangers Admin    (admin)
--
-- All three landlords have a complete profile. landlord1 is also verified,
-- so they can create listings; landlord2 isn't, so they can't (S1-15,
-- #206). landlord3 sent a verification that's waiting for the admin, so
-- the admin dashboard has one to review (S2-11, #207). The DB tests
-- (npm run test:db) rely on all three: try the verification flow on
-- landlord2 and the review on landlord3, then run this file again to put
-- them back.
--
-- The admin can only be made here (or with SQL in the dashboard): the app
-- never lets anyone create or turn their profile into an admin (0014).
--
-- These are fake, dev-only credentials. Never reuse them anywhere real.


-- ── 1. Accounts (auth.users + auth.identities + public.profiles) ────
-- Supabase Auth normally creates these rows for us during sign-up. Here
-- we write them directly so the accounts exist without going through
-- the sign-up form or email confirmation.
--
-- Accounts are matched by EMAIL, not by a hard-coded id. That way, if
-- someone already signed up with one of these emails through the app,
-- we reuse their existing user instead of crashing on the unique email
-- constraint.
do $$
declare
  acct record;
  user_id uuid;
begin
  for acct in
    select *
    from (
      values
        ('landlord1@abangers.test', 'Liza Abellana',   'landlord'),
        ('landlord2@abangers.test', 'Ramon Cabahug',   'landlord'),
        ('landlord3@abangers.test', 'Teresa Alcoseba', 'landlord'),
        ('renter1@abangers.test',   'Bea Lim',         'renter'),
        ('renter2@abangers.test',   'Kyle Mendoza',    'renter'),
        ('admin@abangers.test',     'Abangers Admin',  'admin')
    ) as t (email, full_name, role)
  loop
    select id into user_id from auth.users where email = acct.email;

    if user_id is null then
      -- New account. The empty-string token columns matter: Supabase Auth
      -- errors on login ("converting NULL to string") if they're NULL.
      user_id := gen_random_uuid();

      insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
        created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change
      ) values (
        '00000000-0000-0000-0000-000000000000', user_id, 'authenticated', 'authenticated',
        acct.email, extensions.crypt('Abangers123!', extensions.gen_salt('bf')),
        now(),
        '{"provider": "email", "providers": ["email"]}',
        jsonb_build_object('full_name', acct.full_name, 'role', acct.role),
        now(), now(),
        '', '', '', ''
      );
    else
      -- Existing account: reset it back to the seed state.
      update auth.users
      set encrypted_password = extensions.crypt('Abangers123!', extensions.gen_salt('bf')),
          email_confirmed_at = coalesce(email_confirmed_at, now()),
          raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb)
                               || jsonb_build_object('full_name', acct.full_name, 'role', acct.role),
          updated_at = now()
      where id = user_id;
    end if;

    -- Email/password logins also need a matching identity row.
    insert into auth.identities (
      provider_id, user_id, identity_data, provider,
      last_sign_in_at, created_at, updated_at
    ) values (
      user_id::text, user_id,
      jsonb_build_object('sub', user_id::text, 'email', acct.email, 'email_verified', true),
      'email',
      now(), now(), now()
    )
    on conflict (provider_id, provider) do nothing;

    -- The app-side profile row (role + display name).
    insert into public.profiles (id, role, full_name)
    values (user_id, acct.role, acct.full_name)
    on conflict (id) do update
      set role = excluded.role,
          full_name = excluded.full_name;
  end loop;
end $$;


-- ── 2. Landlord profiles: complete ──────────────────────────────────
-- What a landlord fills in on the Profile page. A complete profile is a
-- name, a PH mobile number (saved as 09 + 9 digits; the form shows
-- +63 917...) and at least one social media link (landlordProfileSchema
-- in src/lib/validations/profile.ts), and the listings insert policy
-- (0012) checks it. The numbers are the ones in
-- their listings below (landlord3 has no listings); the links are made
-- up. landlord1 has only a Facebook link, landlord2 only an Instagram one
-- and landlord3 only an X one, so the policy's "any of the three links"
-- is tested all three ways. email and profile_completed are what the
-- profile forms save too (nothing checks profile_completed). Renters' and
-- the admin's profiles are left alone.
update public.profiles as p
set contact_number    = v.contact_number,
    email             = v.email,
    facebook_url      = v.facebook_url,
    instagram_url     = v.instagram_url,
    x_url             = v.x_url,
    profile_completed = true
from (
  values
    ('landlord1@abangers.test', '09171230011',
     'https://www.facebook.com/abangers.test.liza.abellana', null::text, null::text),
    ('landlord2@abangers.test', '09281230022',
     null::text, 'https://www.instagram.com/abangers.test.ramon.cabahug', null::text),
    ('landlord3@abangers.test', '09391230033',
     null::text, null::text, 'https://x.com/abangers_test_teresa')
) as v (email, contact_number, facebook_url, instagram_url, x_url)
join auth.users as u on u.email = v.email
where p.id = u.id;


-- ── 2b. Renter profiles: complete ───────────────────────────────────
-- What a renter fills in on profile setup (S2-01). Mark seed renters
-- complete with sample gender, status and contact numbers so tests and
-- login go directly to /dashboard/renter. Admin profile is left alone.
update public.profiles as p
set contact_number    = v.contact_number,
    email             = v.email,
    gender            = v.gender,
    occupation_status = v.occupation_status,
    profile_completed = true
from (
  values
    ('renter1@abangers.test', '09181230044', 'Female', 'Student'),
    ('renter2@abangers.test', '09291230055', 'Male',   'Worker')
) as v (email, contact_number, gender, occupation_status)
join auth.users as u on u.email = v.email
where p.id = u.id;

-- ── 3. Landlord verification ────────────────────────────────────────
-- "Verified" means the landlord has an approved landlord_verifications
-- row (0008). Every run leaves the seed landlords with exactly this:
--   landlord1  one submission, approved by the seed admin (verified)
--   landlord2  none (not verified)
--   landlord3  one submission waiting for review (pending), for the admin
--              dashboard (S2-11, #207). It's a passport, so it has only
--              the photo page and the selfie, no back photo. Approve or
--              reject it in the app as often as you like: running this
--              file again puts it back to pending.
-- Both submissions have fixed ids, so a re-run updates them instead of
-- adding more. The DB tests use them too (src/__tests__/db-helpers.ts).
--
-- Anything else the seed landlords submitted (e.g. while trying the
-- submit form, #204) is deleted first. That also keeps the insert below
-- from clashing with another pending or approved row (a landlord can only
-- have one, 23505). The deleted rows' files stay in the
-- verification-documents bucket: SQL can't delete Storage files, so
-- remove them in the dashboard if needed.
--
-- The file paths follow the submit form's folder layout (0009):
-- <landlord id>/<submission id>/<file>. SQL can't upload files either, so
-- supabase/seed-storage.mjs uploads the sample images in
-- supabase/seed-storage/ to these paths (npm run db:seed runs it after
-- this file). A passport's photo page is called id-front, like the
-- submit form calls it.
do $$
declare
  landlord1_submission_id constant uuid := 'b1b2c3d4-0000-4000-8000-000000000001';
  landlord3_submission_id constant uuid := 'b1b2c3d4-0000-4000-8000-000000000002';
  landlord1_id uuid;
  landlord3_id uuid;
  admin_id uuid;
  landlord1_folder text;
  landlord3_folder text;
begin
  select id into landlord1_id
  from auth.users
  where email = 'landlord1@abangers.test';

  select id into landlord3_id
  from auth.users
  where email = 'landlord3@abangers.test';

  select id into admin_id
  from auth.users
  where email = 'admin@abangers.test';

  landlord1_folder :=
    landlord1_id::text || '/' || landlord1_submission_id::text || '/';
  landlord3_folder :=
    landlord3_id::text || '/' || landlord3_submission_id::text || '/';

  delete from public.landlord_verifications as lv
  using auth.users as u
  where lv.landlord_id = u.id
    and u.email in (
      'landlord1@abangers.test',
      'landlord2@abangers.test',
      'landlord3@abangers.test'
    )
    and lv.id not in (landlord1_submission_id, landlord3_submission_id);

  insert into public.landlord_verifications (
    id, landlord_id, id_type, id_front_path, id_back_path, selfie_path,
    status, rejection_reason, consent_given_at, submitted_at, reviewed_at,
    reviewed_by
  ) values
    -- landlord1: approved by the seed admin.
    (landlord1_submission_id, landlord1_id, 'national_id',
     landlord1_folder || 'id-front.jpg', landlord1_folder || 'id-back.jpg',
     landlord1_folder || 'selfie.jpg',
     'approved', null, now(), now(), now(), admin_id),
    -- landlord3: a passport, waiting for review (nobody has reviewed it).
    (landlord3_submission_id, landlord3_id, 'passport',
     landlord3_folder || 'id-front.jpg', null,
     landlord3_folder || 'selfie.jpg',
     'pending', null, now(), now(), null, null)
  on conflict (id) do update
    set landlord_id      = excluded.landlord_id,
        id_type          = excluded.id_type,
        id_front_path    = excluded.id_front_path,
        id_back_path     = excluded.id_back_path,
        selfie_path      = excluded.selfie_path,
        status           = excluded.status,
        rejection_reason = excluded.rejection_reason,
        consent_given_at = excluded.consent_given_at,
        submitted_at     = excluded.submitted_at,
        reviewed_at      = excluded.reviewed_at,
        reviewed_by      = excluded.reviewed_by;
end $$;


-- ── 4. Listings ─────────────────────────────────────────────────────
-- Each listing has a fixed id, so re-running updates it in place
-- instead of inserting a copy. The landlord is looked up by email
-- (landlord ids differ between databases).
--
-- Every listing fills in what the listing form requires (listingSchema
-- in src/lib/validations/listing.ts), so each one can be opened in Edit
-- and saved as it is (#243):
--   - total_rooms is never below available_rooms (the column default is
--     1, which made four of these listings invalid, #231);
--   - city, property_type, occupancy_type and allowed_gender use the
--     form's own option lists (PROPERTY_TYPES, OCCUPANCY_TYPES and
--     GENDER_POLICIES in src/components/LandlordListingForm.tsx), so Edit
--     shows the right choice instead of the form's default.
-- The photos (images, cover_image) aren't set here: SQL can't upload the
-- files, and it doesn't know the project's URL. supabase/seed-storage.mjs
-- uploads one photo per listing and sets them (npm run db:seed runs it
-- after this file).
--
-- There are five published listings (#391): three of landlord1's and two
-- of landlord2's, plus landlord1's archived and draft ones in section 10.
-- An older seed had a sixth, ...0005; it's deleted here so databases
-- seeded before #391 lose it too. Everything that pointed at it (its
-- visit requests, bookings, conversations, favorites and views) goes with
-- it (on delete cascade).
delete from public.listings
where id = 'a1b2c3d4-0000-4000-8000-000000000005';

insert into public.listings (
  id, landlord_id, title, monthly_rent, available_rooms, total_rooms,
  city, property_type, occupancy_type, allowed_gender, amenities,
  description, house_rules, address, latitude, longitude, contact_info,
  availability_status
)
select
  v.id::uuid, u.id, v.title, v.monthly_rent, v.available_rooms, v.total_rooms,
  v.city, v.property_type, v.occupancy_type, v.allowed_gender, v.amenities,
  v.description, v.house_rules, v.address, v.latitude, v.longitude,
  v.contact_info, v.availability_status
from (
  values
    -- Liza Abellana (landlord1)
    ('a1b2c3d4-0000-4000-8000-000000000001', 'landlord1@abangers.test',
     'Abellana Bunk House near USC Talamban', 3200, 4, 6,
     'Cebu City', 'Boarding House', 'Bedspace', 'Any / Co-ed',
     array['WiFi', 'Shared kitchen', 'Laundry area', 'Study area'],
     'Bright bunk-bed rooms a short jeepney ride from USC Talamban. Each bedspace has its own locker, and the rooms share a hot-and-cold shower.',
     'Curfew 10 PM. No visitors in the rooms. Keep the kitchen and the study area clean.',
     'Gov. M. Cuenco Ave, Talamban, Cebu City', 10.3586, 123.9118,
     'Liza Abellana — 0917 123 0011', 'available'),

    ('a1b2c3d4-0000-4000-8000-000000000002', 'landlord1@abangers.test',
     'Air-conditioned Bedspace in Banilad', 4200, 1, 4,
     'Cebu City', 'Boarding House', 'Bedspace', 'Any / Co-ed',
     array['WiFi', 'Air conditioning', 'Private CR', 'Water included'],
     'Quiet, air-conditioned room for four, a short walk from the Banilad malls. Water is included; electricity is split by sub-meter.',
     'No smoking. No pets. Quiet hours from 10 PM to 6 AM.',
     'Paseo Saturnino, Banilad, Cebu City', 10.3440, 123.9140,
     'Liza Abellana — 0917 123 0011', 'almost_full'),

    ('a1b2c3d4-0000-4000-8000-000000000003', 'landlord1@abangers.test',
     'Modern Studio Units near Cebu IT Park', 7500, 0, 5,
     'Cebu City', 'Apartment', 'Studio', 'Any / Co-ed',
     array['WiFi', 'Air conditioning', 'Private CR', 'Kitchenette', '24/7 security'],
     'Furnished studios for working professionals, five minutes on foot from Cebu IT Park. Each unit has a kitchenette, a wardrobe and its own CR.',
     'No curfew. No loud parties. Electricity billed separately per sub-meter.',
     'W. Geonzon St, Apas, Cebu City', 10.3307, 123.9050,
     'Liza Abellana — 0917 123 0011', 'fully_occupied'),

    -- Ramon Cabahug (landlord2)
    ('a1b2c3d4-0000-4000-8000-000000000004', 'landlord2@abangers.test',
     'Cabahug Student Dorm near CIT-U', 2700, 6, 10,
     'Cebu City', 'Dormitory', 'Shared Room', 'Any / Co-ed',
     array['WiFi', 'Shared CR', 'Water included', 'Electricity included'],
     'Affordable shared rooms for students, walking distance to CIT-U. Water and electricity are included in the rent.',
     'Curfew 11 PM. Cooking allowed in the shared kitchen only.',
     'N. Bacalso Ave, Labangon, Cebu City', 10.2945, 123.8812,
     'Ramon Cabahug — 0928 123 0022', 'available'),

    ('a1b2c3d4-0000-4000-8000-000000000006', 'landlord2@abangers.test',
     'Quiet Single Rooms in Mabolo', 3000, 3, 5,
     'Cebu City', 'Boarding House', 'Single Room', 'Any / Co-ed',
     array['Shared CR', 'Water included', 'Study area'],
     'Private single rooms with a window and a study desk, near SM City Cebu and the Mabolo jeepney routes.',
     'Curfew 10 PM. One-month advance and one-month deposit required.',
     'Pope John Paul II Ave, Mabolo, Cebu City', 10.3175, 123.9165,
     'Ramon Cabahug — 0928 123 0022', 'available')
) as v (
  id, landlord_email, title, monthly_rent, available_rooms, total_rooms,
  city, property_type, occupancy_type, allowed_gender, amenities,
  description, house_rules, address, latitude, longitude, contact_info,
  availability_status
)
join auth.users u on u.email = v.landlord_email
on conflict (id) do update
  set landlord_id         = excluded.landlord_id,
      title               = excluded.title,
      monthly_rent        = excluded.monthly_rent,
      available_rooms     = excluded.available_rooms,
      total_rooms         = excluded.total_rooms,
      city                = excluded.city,
      property_type       = excluded.property_type,
      occupancy_type      = excluded.occupancy_type,
      allowed_gender      = excluded.allowed_gender,
      amenities           = excluded.amenities,
      description         = excluded.description,
      house_rules         = excluded.house_rules,
      address             = excluded.address,
      latitude            = excluded.latitude,
      longitude           = excluded.longitude,
      contact_info        = excluded.contact_info,
      availability_status = excluded.availability_status;

-- ── 5. Visit requests ───────────────────────────────────────────────
-- Nine requests from the seed renters (0017, #107; renamed in 0018,
-- #321), in every status and on both landlord1's and landlord2's
-- listings, so the visit pages (#110, #113) and Renter Management (#284)
-- have something to show, and the DB tests
-- (src/__tests__/rls-visit-requests.db.test.ts) have rows to check
-- against:
--
--   1  renter2  Abellana Bunk House (landlord1)       pending    in 3 days, 10:00
--   2  renter1  Banilad bedspace (landlord1)          confirmed  yesterday, 15:00
--                                                     (ready to mark completed)
--   3  renter1  Abellana Bunk House                   completed  a week ago, 10:00
--   4  renter2  Banilad bedspace                      declined   in 5 days, 13:00,
--                                                     with a reason
--   5  renter1  Abellana Bunk House                   cancelled  in 4 days, 11:00
--   6  renter1  Cabahug Student Dorm (landlord2)      pending    in 3 days, 14:00
--   7  renter2  Mabolo single rooms (landlord2)       confirmed  in 2 days, 16:00
--                                                     (too early to mark completed)
--   8  renter2  Abellana Bunk House (landlord1)       no_show    3 days ago, 12:00
--   9  renter2  Cabahug Student Dorm (landlord2)      pending    2 days ago, 11:00
--                                                     (passed "No response")
--
-- The days count from today on the Philippine clock, the time zone 0017
-- uses, so each run moves them along: the pending and confirmed requests
-- stay ahead (except requests 2 and 9, which stay in the past). Each landlord's
-- pending and confirmed requests start at different hours, so moving
-- them a day can never put two of them in one slot (0017's slot lock).
--
-- Every request has a fixed id, so a re-run updates it instead of adding
-- another, and the DB tests use the ids (src/__tests__/db-helpers.ts).
-- The renters are looked up by email, like the listings' landlords
-- above, and 0017's trigger fills in landlord_id from the listing.
--
-- This runs as postgres, so 0017's RLS and its status-change trigger
-- don't apply: a request that was confirmed, declined or cancelled in
-- the app goes back to what's below.
--
-- Anything else the seed renters requested (e.g. while trying the form,
-- #108) is deleted first: nobody can delete a request from the app
-- (0017), and a leftover pending one could hold a slot or a listing that
-- a request below needs (23505). Other accounts' requests are left
-- alone, so if one of them holds one of these slots, this fails with
-- 23505: cancel that request in the app, then run this file again.
delete from public.visit_requests as vr
using auth.users as u
where vr.renter_id = u.id
  and u.email in ('renter1@abangers.test', 'renter2@abangers.test')
  and vr.id not in (
    'c1b2c3d4-0000-4000-8000-000000000001',
    'c1b2c3d4-0000-4000-8000-000000000002',
    'c1b2c3d4-0000-4000-8000-000000000003',
    'c1b2c3d4-0000-4000-8000-000000000004',
    'c1b2c3d4-0000-4000-8000-000000000005',
    'c1b2c3d4-0000-4000-8000-000000000006',
    'c1b2c3d4-0000-4000-8000-000000000007',
    'c1b2c3d4-0000-4000-8000-000000000008',
    'c1b2c3d4-0000-4000-8000-000000000009'
  );

insert into public.visit_requests (
  id, listing_id, renter_id, visit_date, start_time, end_time,
  attendees, message, status, decline_reason
)
select
  v.id::uuid,
  v.listing_id::uuid,
  u.id,
  (now() at time zone 'Asia/Manila')::date + v.days_from_today,
  v.start_time::time,
  v.end_time::time,
  v.attendees,
  v.message,
  v.status,
  v.decline_reason
from (
  values
    ('c1b2c3d4-0000-4000-8000-000000000001',
     'a1b2c3d4-0000-4000-8000-000000000001', 'renter2@abangers.test',
     3, '10:00', '11:00', 2,
     'Hello po! Can my older sister come along to check the bunk beds?',
     'pending', null),

    ('c1b2c3d4-0000-4000-8000-000000000002',
     'a1b2c3d4-0000-4000-8000-000000000002', 'renter1@abangers.test',
     -1, '15:00', '16:00', 1,
     'I would like to see the aircon and the shared CR first.',
     'confirmed', null),

    ('c1b2c3d4-0000-4000-8000-000000000003',
     'a1b2c3d4-0000-4000-8000-000000000001', 'renter1@abangers.test',
     -7, '10:00', '11:00', 1,
     null,
     'completed', null),

    ('c1b2c3d4-0000-4000-8000-000000000004',
     'a1b2c3d4-0000-4000-8000-000000000002', 'renter2@abangers.test',
     5, '13:00', '14:00', 1,
     'Is a bedspace still free for January?',
     'declined', 'Sorry, I''m out of town that day. Please pick another date.'),

    ('c1b2c3d4-0000-4000-8000-000000000005',
     'a1b2c3d4-0000-4000-8000-000000000001', 'renter1@abangers.test',
     4, '11:00', '12:00', 2,
     null,
     'cancelled', null),

    ('c1b2c3d4-0000-4000-8000-000000000006',
     'a1b2c3d4-0000-4000-8000-000000000004', 'renter1@abangers.test',
     3, '14:00', '15:00', 2,
     'A classmate of mine is also looking for a room, can she join?',
     'pending', null),

    ('c1b2c3d4-0000-4000-8000-000000000007',
     'a1b2c3d4-0000-4000-8000-000000000006', 'renter2@abangers.test',
     2, '16:00', '17:00', 1,
     null,
     'confirmed', null),

    ('c1b2c3d4-0000-4000-8000-000000000008',
     'a1b2c3d4-0000-4000-8000-000000000001', 'renter2@abangers.test',
     -3, '12:00', '13:00', 1,
     null,
     'no_show', null),

    ('c1b2c3d4-0000-4000-8000-000000000009',
     'a1b2c3d4-0000-4000-8000-000000000004', 'renter2@abangers.test',
     -2, '11:00', '12:00', 1,
     'Can I drop by after my morning class?',
     'pending', null)
) as v (
  id, listing_id, renter_email, days_from_today, start_time, end_time,
  attendees, message, status, decline_reason
)
join auth.users as u on u.email = v.renter_email
on conflict (id) do update
  set listing_id     = excluded.listing_id,
      renter_id      = excluded.renter_id,
      landlord_id    = excluded.landlord_id,
      visit_date     = excluded.visit_date,
      start_time     = excluded.start_time,
      end_time       = excluded.end_time,
      attendees      = excluded.attendees,
      message        = excluded.message,
      status         = excluded.status,
      decline_reason = excluded.decline_reason;


-- ── 6. Visit availability ───────────────────────────────────────────
-- landlord1 and landlord2 get open hours every day of the week
-- (09:00-17:00) so section 5's moving visit dates and #108/#109 tests
-- always fall inside their schedule.
--
-- landlord3's hours are cleared on every run so #106's "no hours yet"
-- empty state (and first-time insert) can always be tested again.
delete from public.landlord_visit_availability as lva
using auth.users as u
where lva.landlord_id = u.id
  and u.email = 'landlord3@abangers.test';

insert into public.landlord_visit_availability (
  landlord_id, available_days, start_time, end_time
)
select
  u.id,
  v.available_days,
  v.start_time::time,
  v.end_time::time
from (
  values
    ('landlord1@abangers.test', array[1, 2, 3, 4, 5, 6, 7]::smallint[], '09:00', '17:00'),
    ('landlord2@abangers.test', array[1, 2, 3, 4, 5, 6, 7]::smallint[], '09:00', '17:00')
) as v (landlord_email, available_days, start_time, end_time)
join auth.users as u on u.email = v.landlord_email
on conflict (landlord_id) do update
  set available_days = excluded.available_days,
      start_time     = excluded.start_time,
      end_time       = excluded.end_time;


-- ── 7. Bookings ─────────────────────────────────────────────────────
-- Five fixed-id bookings covering all four stages (0028, #362) for
-- Renter Management (#284, #285, #363) and DB tests (rls-bookings.db.test.ts):
--   1  renter1  Modern Studio Units near IT Park (landlord1)  active
--   2  renter2  Quiet Single Rooms in Mabolo (landlord2)      reserved
--   3  renter2  Modern Studio Units near IT Park (landlord1)  reserved
--   4  renter1  Cabahug Student Dorm (landlord2)              completed
--   5  renter1  Cabahug Student Dorm (landlord2)              cancelled
--
-- Leaves Abellana Bunk House (...0001) and Banilad bedspace (...0002)
-- free for renter1 in #128/#129 tests. Any other bookings by seed
-- renters are deleted first so re-running stays idempotent (a booking
-- made after a cancel won't clash with putting booking 2 back to
-- reserved).
delete from public.bookings as b
using auth.users as u
where b.renter_id = u.id
  and u.email in ('renter1@abangers.test', 'renter2@abangers.test')
  and b.id not in (
    'd1b2c3d4-0000-4000-8000-000000000001',
    'd1b2c3d4-0000-4000-8000-000000000002',
    'd1b2c3d4-0000-4000-8000-000000000003',
    'd1b2c3d4-0000-4000-8000-000000000004',
    'd1b2c3d4-0000-4000-8000-000000000005'
  );

insert into public.bookings (id, renter_id, listing_id, status)
select v.id::uuid, u.id, v.listing_id::uuid, v.status
from (
  values
    ('d1b2c3d4-0000-4000-8000-000000000001', 'renter1@abangers.test',
     'a1b2c3d4-0000-4000-8000-000000000003', 'active'),
    ('d1b2c3d4-0000-4000-8000-000000000002', 'renter2@abangers.test',
     'a1b2c3d4-0000-4000-8000-000000000006', 'reserved'),
    ('d1b2c3d4-0000-4000-8000-000000000003', 'renter2@abangers.test',
     'a1b2c3d4-0000-4000-8000-000000000003', 'reserved'),
    ('d1b2c3d4-0000-4000-8000-000000000004', 'renter1@abangers.test',
     'a1b2c3d4-0000-4000-8000-000000000004', 'completed'),
    ('d1b2c3d4-0000-4000-8000-000000000005', 'renter1@abangers.test',
     'a1b2c3d4-0000-4000-8000-000000000004', 'cancelled')
) as v (id, renter_email, listing_id, status)
join auth.users as u on u.email = v.renter_email
on conflict (id) do update
  set renter_id  = excluded.renter_id,
      listing_id = excluded.listing_id,
      status     = excluded.status;


-- ── 8. Conversations & Messages (S3-05, #22) ─────────────────────────
-- Seed conversations and messages for in-platform messaging (#115, #116)
-- and DB tests (rls-conversations.db.test.ts):
--   Conversation 1: renter1 <-> landlord1 on Abellana Bunk House (...0001)
--   Conversation 2: renter2 <-> landlord2 on Cabahug Student Dorm (...0004)
--
-- Any other conversations by seed renters are deleted first so re-running
-- stays idempotent. Deleting a conversation cascade-deletes its messages.
delete from public.conversations as c
using auth.users as u
where c.renter_id = u.id
  and u.email in ('renter1@abangers.test', 'renter2@abangers.test')
  and c.id not in (
    'e1b2c3d4-0000-4000-8000-000000000001',
    'e1b2c3d4-0000-4000-8000-000000000002'
  );

insert into public.conversations (id, listing_id, renter_id, landlord_id, created_at, updated_at)
select
  v.id::uuid,
  v.listing_id::uuid,
  r.id,
  l.id,
  now() - interval '2 hours',
  now() - interval '10 minutes'
from (
  values
    ('e1b2c3d4-0000-4000-8000-000000000001', 'a1b2c3d4-0000-4000-8000-000000000001',
     'renter1@abangers.test', 'landlord1@abangers.test'),
    ('e1b2c3d4-0000-4000-8000-000000000002', 'a1b2c3d4-0000-4000-8000-000000000004',
     'renter2@abangers.test', 'landlord2@abangers.test')
) as v (id, listing_id, renter_email, landlord_email)
join auth.users as r on r.email = v.renter_email
join auth.users as l on l.email = v.landlord_email
on conflict (id) do update
  set listing_id  = excluded.listing_id,
      renter_id   = excluded.renter_id,
      landlord_id = excluded.landlord_id,
      updated_at  = excluded.updated_at;

-- Any other messages in the seed conversations are deleted first so re-running
-- seed resets the thread to its pristine state.
delete from public.messages
where conversation_id in (
  'e1b2c3d4-0000-4000-8000-000000000001',
  'e1b2c3d4-0000-4000-8000-000000000002'
)
and id not in (
  'f1b2c3d4-0000-4000-8000-000000000001',
  'f1b2c3d4-0000-4000-8000-000000000002',
  'f1b2c3d4-0000-4000-8000-000000000003',
  'f1b2c3d4-0000-4000-8000-000000000004'
);

-- Seed messages: one read message and one unread message per conversation.
insert into public.messages (id, conversation_id, sender_id, content, read_at, created_at, storage_path, file_name)
select
  v.id::uuid,
  v.conversation_id::uuid,
  u.id,
  v.content,
  case when v.is_read then now() - interval '1 hour' else null end,
  v.created_at,
  v.storage_path,
  v.file_name
from (
  values
    ('f1b2c3d4-0000-4000-8000-000000000001', 'e1b2c3d4-0000-4000-8000-000000000001',
     'renter1@abangers.test', 'Hi po! Does each bedspace come with its own locker?', true, now() - interval '2 hours',
     null::text, null::text),
    ('f1b2c3d4-0000-4000-8000-000000000002', 'e1b2c3d4-0000-4000-8000-000000000001',
     'landlord1@abangers.test', 'Hello! Yes, every bed has a locker. Here''s a photo of the room.', false, now() - interval '10 minutes',
     'e1b2c3d4-0000-4000-8000-000000000001/sample-attachment.jpg', 'sample-attachment.jpg'),

    ('f1b2c3d4-0000-4000-8000-000000000003', 'e1b2c3d4-0000-4000-8000-000000000002',
     'renter2@abangers.test', 'Good day! Are water and electricity really included in the rent?', true, now() - interval '1 hour',
     null::text, null::text),
    ('f1b2c3d4-0000-4000-8000-000000000004', 'e1b2c3d4-0000-4000-8000-000000000002',
     'landlord2@abangers.test', 'Yes, both are included. No extra bills except your own load.', false, now() - interval '5 minutes',
     null::text, null::text)
) as v (id, conversation_id, sender_email, content, is_read, created_at, storage_path, file_name)
join auth.users as u on u.email = v.sender_email
on conflict (id) do update
  set conversation_id = excluded.conversation_id,
      sender_id       = excluded.sender_id,
      content         = excluded.content,
      read_at         = excluded.read_at,
      created_at      = excluded.created_at,
      storage_path    = excluded.storage_path,
      file_name       = excluded.file_name;


-- ── 9. Notifications (S3-06, #24) ───────────────────────────────────
-- Seed notifications for in-platform notifications (#119, #120, #121)
-- and DB tests (rls-notifications.db.test.ts):
--   renter1: 1 unread visit confirmation, 1 read message notification
--   landlord1: 1 unread visit request, 1 unread message notification
--   renter2: 1 read visit decline notification
--
-- Written from the seed visit requests and messages each notification is about,
-- joining by fixed id so visit_date, listing title, and sender name match the
-- seed rows exactly, using the trigger's wording.
--
-- Any other notifications by seed users are deleted first so re-running
-- stays idempotent.
delete from public.notifications as n
using auth.users as u
where n.user_id = u.id
  and u.email in (
    'renter1@abangers.test',
    'renter2@abangers.test',
    'landlord1@abangers.test',
    'landlord2@abangers.test'
  )
  and n.id not in (
    '11b2c3d4-0000-4000-8000-000000000001',
    '11b2c3d4-0000-4000-8000-000000000002',
    '11b2c3d4-0000-4000-8000-000000000003',
    '11b2c3d4-0000-4000-8000-000000000004',
    '11b2c3d4-0000-4000-8000-000000000005'
  );

-- Visit request notifications (linked to Section 5 visit_requests by fixed ID)
insert into public.notifications (
  id,
  user_id,
  type,
  title,
  message,
  link,
  read,
  created_at
)
select
  cfg.notif_id::uuid,
  case
    when cfg.recipient_role = 'renter' then vr.renter_id
    else vr.landlord_id
  end,
  cfg.notif_type,
  cfg.notif_title,
  case cfg.notif_type
    when 'visit_request_confirmed' then
      left(format('Your visit request for %s on %s has been confirmed.', coalesce(l.title, 'the listing'), vr.visit_date), 1000)
    when 'visit_request_new' then
      left(format('You have a new visit request for %s on %s.', coalesce(l.title, 'your listing'), vr.visit_date), 1000)
    when 'visit_request_declined' then
      case
        when vr.decline_reason is not null and btrim(vr.decline_reason) <> '' then
          left(format('Your visit request for %s on %s was declined: %s', coalesce(l.title, 'the listing'), vr.visit_date, vr.decline_reason), 1000)
        else
          left(format('Your visit request for %s on %s was declined.', coalesce(l.title, 'the listing'), vr.visit_date), 1000)
      end
    when 'visit_request_cancelled' then
      left(format('The visit request for %s on %s was cancelled.', coalesce(l.title, 'your listing'), vr.visit_date), 1000)
  end,
  cfg.link,
  cfg.is_read,
  cfg.created_at
from (
  values
    ('11b2c3d4-0000-4000-8000-000000000001', 'c1b2c3d4-0000-4000-8000-000000000002',
     'renter', 'visit_request_confirmed', 'Visit Request Confirmed',
     '/dashboard/renter/visits', false, now() - interval '1 hour'),

    ('11b2c3d4-0000-4000-8000-000000000003', 'c1b2c3d4-0000-4000-8000-000000000001',
     'landlord', 'visit_request_new', 'New Visit Request',
     '/dashboard/landlord/visit-requests', false, now() - interval '30 minutes'),

    ('11b2c3d4-0000-4000-8000-000000000005', 'c1b2c3d4-0000-4000-8000-000000000004',
     'renter', 'visit_request_declined', 'Visit Request Declined',
     '/dashboard/renter/visits', true, now() - interval '3 hours')
) as cfg (notif_id, request_id, recipient_role, notif_type, notif_title, link, is_read, created_at)
join public.visit_requests as vr on vr.id = cfg.request_id::uuid
join public.listings as l on l.id = vr.listing_id
on conflict (id) do update
  set user_id    = excluded.user_id,
      type       = excluded.type,
      title      = excluded.title,
      message    = excluded.message,
      link       = excluded.link,
      read       = excluded.read,
      created_at = excluded.created_at;

-- Message notifications (linked to Section 8 messages by fixed ID)
insert into public.notifications (
  id,
  user_id,
  type,
  title,
  message,
  link,
  read,
  created_at
)
select
  cfg.notif_id::uuid,
  case
    when m.sender_id = c.renter_id then c.landlord_id
    else c.renter_id
  end,
  'message_new',
  'New Message',
  left(format('%s: %s', coalesce(p.full_name, 'New message'), substring(btrim(m.content) from 1 for 150)), 1000),
  cfg.link,
  cfg.is_read,
  m.created_at
from (
  values
    ('11b2c3d4-0000-4000-8000-000000000002', 'f1b2c3d4-0000-4000-8000-000000000002',
     '/dashboard/renter/messages', true),

    ('11b2c3d4-0000-4000-8000-000000000004', 'f1b2c3d4-0000-4000-8000-000000000001',
     '/dashboard/landlord/messages', false)
) as cfg (notif_id, message_id, link, is_read)
join public.messages as m on m.id = cfg.message_id::uuid
join public.conversations as c on c.id = m.conversation_id
left join public.profiles as p on p.id = m.sender_id
on conflict (id) do update
  set user_id    = excluded.user_id,
      type       = excluded.type,
      title      = excluded.title,
      message    = excluded.message,
      link       = excluded.link,
      read       = excluded.read,
      created_at = excluded.created_at;

-- ── 10. Listing Visibility: Reset seed listings, seed draft & archived (S3-11 #275) ──
-- Explicitly reset the 5 baseline seed listings back to visibility = 'published'
-- on every seed run so tests that archive them never leave them permanently archived.
update public.listings
set visibility = 'published'
where id in (
  'a1b2c3d4-0000-4000-8000-000000000001',
  'a1b2c3d4-0000-4000-8000-000000000002',
  'a1b2c3d4-0000-4000-8000-000000000003',
  'a1b2c3d4-0000-4000-8000-000000000004',
  'a1b2c3d4-0000-4000-8000-000000000006'
);

-- Seed sample archived and draft listings for Liza Abellana (landlord1).
-- Resets images, cover_image and description back to null on conflict so
-- ...0008 stays an incomplete draft across re-runs (seed-storage.mjs puts the
-- sample photo back on ...0007 right after this file).
insert into public.listings (
  id, landlord_id, title, monthly_rent, available_rooms, total_rooms,
  city, property_type, occupancy_type, allowed_gender, amenities,
  house_rules, description, images, cover_image,
  address, latitude, longitude, contact_info, availability_status,
  visibility
)
select
  v.id::uuid, u.id, v.title, v.monthly_rent, v.available_rooms, v.total_rooms,
  v.city, v.property_type, v.occupancy_type, v.allowed_gender, v.amenities,
  v.house_rules, v.description, v.images, v.cover_image,
  v.address, v.latitude, v.longitude, v.contact_info, v.availability_status,
  v.visibility
from (
  values
    ('a1b2c3d4-0000-4000-8000-000000000007', 'landlord1@abangers.test',
     'Talamban Bunk House Annex (closed for repairs)', 2900, 2, 4,
     'Cebu City', 'Dormitory', 'Shared Room', 'Any / Co-ed',
     array['WiFi', 'Shared kitchen'],
     'Quiet hours after 10 PM.', null::text, null::text[], null::text,
     'Gov. M. Cuenco Ave, Talamban, Cebu City', 10.3592, 123.9124,
     'Liza Abellana — 0917 123 0011', 'available', 'archived'),

    ('a1b2c3d4-0000-4000-8000-000000000008', 'landlord1@abangers.test',
     'Draft: Loft Room near Ayala Center Cebu', 5500, 1, 1,
     'Cebu City', 'Apartment', 'Studio', 'Any / Co-ed',
     array['WiFi'],
     'Still being furnished.', null::text, null::text[], null::text,
     'Cardinal Rosales Ave, Cebu Business Park, Cebu City', 10.3180, 123.9050,
     'Liza Abellana — 0917 123 0011', 'available', 'draft')
) as v (
  id, landlord_email, title, monthly_rent, available_rooms, total_rooms,
  city, property_type, occupancy_type, allowed_gender, amenities,
  house_rules, description, images, cover_image,
  address, latitude, longitude, contact_info, availability_status,
  visibility
)
join auth.users as u on u.email = v.landlord_email
on conflict (id) do update
  set title               = excluded.title,
      monthly_rent        = excluded.monthly_rent,
      available_rooms     = excluded.available_rooms,
      total_rooms         = excluded.total_rooms,
      city                = excluded.city,
      property_type       = excluded.property_type,
      occupancy_type      = excluded.occupancy_type,
      allowed_gender      = excluded.allowed_gender,
      amenities           = excluded.amenities,
      house_rules         = excluded.house_rules,
      description         = excluded.description,
      images              = excluded.images,
      cover_image         = excluded.cover_image,
      address             = excluded.address,
      latitude            = excluded.latitude,
      longitude           = excluded.longitude,
      contact_info        = excluded.contact_info,
      availability_status = excluded.availability_status,
      visibility          = excluded.visibility;

-- ── 11. Listing Views (S3-12 #279) ───────────────────────────────────
-- Clear seed renters' existing views first so re-running the seed cleans up
-- any views recorded during manual testing, then insert fixed-ID seed views.
delete from public.listing_views
where viewer_id in (
  select id from auth.users
  where email in ('renter1@abangers.test', 'renter2@abangers.test')
);

insert into public.listing_views (id, listing_id, viewer_id, created_at)
select
  v.id::uuid,
  v.listing_id::uuid,
  u.id,
  v.created_at
from (
  values
    -- renter1 & renter2 viewed landlord1's Abellana Bunk House (2 unique views)
    ('21b2c3d4-0000-4000-8000-000000000001', 'a1b2c3d4-0000-4000-8000-000000000001',
     'renter1@abangers.test', now() - interval '2 days'),
    ('21b2c3d4-0000-4000-8000-000000000002', 'a1b2c3d4-0000-4000-8000-000000000001',
     'renter2@abangers.test', now() - interval '1 day'),
    -- renter1 viewed landlord1's Banilad bedspace (1 unique view)
    ('21b2c3d4-0000-4000-8000-000000000003', 'a1b2c3d4-0000-4000-8000-000000000002',
     'renter1@abangers.test', now() - interval '12 hours'),
    -- renter1 viewed landlord2's Cabahug Student Dorm (1 unique view)
    ('21b2c3d4-0000-4000-8000-000000000004', 'a1b2c3d4-0000-4000-8000-000000000004',
     'renter1@abangers.test', now() - interval '6 hours')
) as v (id, listing_id, viewer_email, created_at)
join auth.users as u on u.email = v.viewer_email
join public.listings as l on l.id = v.listing_id::uuid
on conflict (id) do update
  set listing_id = excluded.listing_id,
      viewer_id  = excluded.viewer_id,
      created_at = excluded.created_at;


-- ── 12. Booking Bills (S3-18.1 #383) ─────────────────────────────────
-- Six fixed-id bills on seed bookings 1 (active), 2 (reserved) and 4
-- (completed), dated from the day the seed runs on the Philippine clock.
-- Any extra bills added on the seed bookings during manual testing are
-- deleted first so re-running stays idempotent.
delete from public.booking_bills
where booking_id in (
  'd1b2c3d4-0000-4000-8000-000000000001',
  'd1b2c3d4-0000-4000-8000-000000000002',
  'd1b2c3d4-0000-4000-8000-000000000003',
  'd1b2c3d4-0000-4000-8000-000000000004',
  'd1b2c3d4-0000-4000-8000-000000000005'
)
  and id not in (
    '31b2c3d4-0000-4000-8000-000000000001',
    '31b2c3d4-0000-4000-8000-000000000002',
    '31b2c3d4-0000-4000-8000-000000000003',
    '31b2c3d4-0000-4000-8000-000000000004',
    '31b2c3d4-0000-4000-8000-000000000005',
    '31b2c3d4-0000-4000-8000-000000000006'
  );

insert into public.booking_bills (
  id, booking_id, category, label, amount, due_date, note,
  status, paid_at, payment_method, payment_reference
)
select
  v.id::uuid,
  v.booking_id::uuid,
  v.category,
  v.label,
  v.amount,
  (now() at time zone 'Asia/Manila')::date + v.due_days_offset,
  v.note,
  v.status,
  v.paid_at,
  v.payment_method,
  v.payment_reference
from (
  values
    -- Booking 1 (renter1, landlord1, active): paid, unpaid, overdue, void
    ('31b2c3d4-0000-4000-8000-000000000001',
     'd1b2c3d4-0000-4000-8000-000000000001',
     'rent', 'Monthly Rent', 7500.00, -1, 'Monthly room rent',
     'paid',
     least(
       now(),
       (date_trunc('month', now() at time zone 'Asia/Manila') at time zone 'Asia/Manila') + interval '10 hours'
     ),
     'gcash', 'GCASH-9028144'),

    ('31b2c3d4-0000-4000-8000-000000000002',
     'd1b2c3d4-0000-4000-8000-000000000001',
     'electricity', 'Electricity (Sub-meter)', 850.00, 5, '71 kWh @ ₱12/kWh',
     'unpaid', null::timestamptz, null::text, null::text),

    ('31b2c3d4-0000-4000-8000-000000000003',
     'd1b2c3d4-0000-4000-8000-000000000001',
     'water', 'Water Utility', 250.00, -5, 'Shared meter reading',
     'unpaid', null::timestamptz, null::text, null::text),

    ('31b2c3d4-0000-4000-8000-000000000004',
     'd1b2c3d4-0000-4000-8000-000000000001',
     'internet', 'Wi-Fi Share (Duplicate)', 200.00, 5, 'Entered twice by mistake',
     'void', null::timestamptz, null::text, null::text),

    -- Booking 2 (renter2, landlord2, reserved): unpaid deposit
    ('31b2c3d4-0000-4000-8000-000000000005',
     'd1b2c3d4-0000-4000-8000-000000000002',
     'deposit', 'Security Deposit', 3000.00, 3, '1 month security deposit due on move-in',
     'unpaid', null::timestamptz, null::text, null::text),

    -- Booking 4 (renter1, landlord2, completed): unpaid bill for "Ended, still owes"
    ('31b2c3d4-0000-4000-8000-000000000006',
     'd1b2c3d4-0000-4000-8000-000000000004',
     'electricity', 'Final Electricity Reading', 620.00, -2, 'Final sub-meter balance after move-out',
     'unpaid', null::timestamptz, null::text, null::text)
) as v (
  id, booking_id, category, label, amount, due_days_offset, note,
  status, paid_at, payment_method, payment_reference
)
on conflict (id) do update
  set booking_id        = excluded.booking_id,
      landlord_id       = excluded.landlord_id,
      renter_id         = excluded.renter_id,
      category          = excluded.category,
      label             = excluded.label,
      amount            = excluded.amount,
      due_date          = excluded.due_date,
      note              = excluded.note,
      status            = excluded.status,
      paid_at           = excluded.paid_at,
      payment_method    = excluded.payment_method,
      payment_reference = excluded.payment_reference;




