// Abangers — development seed files (S1-15, #206; listing photos #243)
//
// Uploads the files supabase/seed.sql points to but can't upload itself
// (SQL can only write Storage's database rows, not the files):
//   1. the sample ID photos and selfies of the seed verifications
//      (seed.sql, section 3) to the private verification-documents bucket
//      (0009): landlord1's approved one, and landlord3's pending one for
//      the admin dashboard to review (S2-11, #207);
//   2. one photo per published or archived seed listing (landlord1's and
//      landlord2's; landlord3 has none), to the public listing-photos
//      bucket (0013), set as that listing's photo and cover photo
//      (seed.sql, sections 4 and 10). The listing form requires both, so
//      without them no seed listing could be saved through Edit (#243).
//      landlord1's draft (...0008) stays without a photo on purpose;
//   3. a sample chat attachment for seed conversation 1 to the private
//      chat-attachments bucket (0023, #329).
//
// HOW TO RUN: `npm run db:seed` runs this right after seed.sql. On its
// own: `node supabase/seed-storage.mjs`. It needs NEXT_PUBLIC_SUPABASE_URL
// and NEXT_PUBLIC_SUPABASE_ANON_KEY, from .env.local (read automatically,
// like `next dev` does) or from the environment. CI runs it too
// (.github/workflows/ci.yml, #258): twice on every PR, against its
// throwaway Supabase, and on the shared project after every database
// merge, with those two variables set for the run.
//
// NO SERVICE KEY: it signs in as each seed landlord with the anon key,
// like the app does, so every upload and update goes through the
// policies. Since 0013 a landlord can only upload into their own folder,
// so each landlord uploads their own copy of the listing photo.
//
// SAFE TO RE-RUN: a file that's already there is left alone (Storage
// answers "409"). Landlords can't replace or delete their verification
// files, on purpose, so to change a sample image, delete it in the
// Supabase dashboard (Storage → the bucket) and run this again. Setting
// the listings' photos is an update to the same value, so it can run any
// number of times; it also undoes photos added to a seed listing while
// testing (the uploaded files stay in the bucket).
//
// The ID photos and selfie in supabase/seed-storage/ are placeholders:
// grey cards that say SAMPLE. Never put a real ID or a photo of a real
// person there. The listing photos (listing-<n>.jpg) are room photos from
// Unsplash, free to use under the Unsplash License (#391):
//   listing-1.jpg  unsplash.com/photos/ZRHlLtYv5cU
//   listing-2.jpg  unsplash.com/photos/r3dQ0K3nDzg
//   listing-3.jpg  unsplash.com/photos/3oBiGu3F478
//   listing-4.jpg  unsplash.com/photos/4jjzDlartfA
//   listing-6.jpg  unsplash.com/photos/5UuMPgXHekA
//   listing-7.jpg  unsplash.com/photos/Xl5yRCCh_Iw

import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const VERIFICATION_BUCKET = "verification-documents";
const LISTING_PHOTOS_BUCKET = "listing-photos";

// The seed submissions: the fixed ids in seed.sql, section 3.
const LANDLORD1_SUBMISSION_ID = "b1b2c3d4-0000-4000-8000-000000000001";
const LANDLORD3_SUBMISSION_ID = "b1b2c3d4-0000-4000-8000-000000000002";

// Dev-only seed credentials, already public in supabase/seed.sql.
const LANDLORD1_EMAIL = "landlord1@abangers.test";
const LANDLORD2_EMAIL = "landlord2@abangers.test";
const LANDLORD3_EMAIL = "landlord3@abangers.test";
const PASSWORD = "Abangers123!";

// Each seed landlord's listings that get a photo (the fixed ids in
// seed.sql, sections 4 and 10), with the file in supabase/seed-storage/
// that becomes its photo. It goes in the landlord's folder as
// <landlord id>/seed/<file>: the "seed" folder keeps it apart from the
// photos the app uploads (<landlord id>/<timestamp>-<random>.jpg).
const SEED_LISTING_PHOTOS = {
  [LANDLORD1_EMAIL]: [
    ["a1b2c3d4-0000-4000-8000-000000000001", "listing-1.jpg"],
    ["a1b2c3d4-0000-4000-8000-000000000002", "listing-2.jpg"],
    ["a1b2c3d4-0000-4000-8000-000000000003", "listing-3.jpg"],
    ["a1b2c3d4-0000-4000-8000-000000000007", "listing-7.jpg"],
  ],
  [LANDLORD2_EMAIL]: [
    ["a1b2c3d4-0000-4000-8000-000000000004", "listing-4.jpg"],
    ["a1b2c3d4-0000-4000-8000-000000000006", "listing-6.jpg"],
  ],
};

// The image sent as the seed chat attachment (section 3 below).
const CHAT_ATTACHMENT_FILE = "listing-1.jpg";

function fail(message) {
  console.error(`seed-storage: ${message}`);
  process.exit(1);
}

// .env.local sits in the repo root, one folder up from this file.
const envFile = fileURLToPath(new URL("../.env.local", import.meta.url));
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !anonKey) {
  fail(
    "missing NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY — copy .env.example to .env.local first.",
  );
}

// One client per landlord, so each one's uploads and updates run as them.
// There's no signOut() at the end: its default scope is "global", which
// would also log that seed account out of every browser using it.
async function signInAs(email) {
  const supabase = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: PASSWORD,
  });
  if (error) {
    fail(
      `couldn't sign in as ${email} (${error.message}). Load seed.sql first: npm run db:seed`,
    );
  }

  return { supabase, userId: data.user.id };
}

// Uploads one sample image from supabase/seed-storage/, leaving a file
// that's already there alone.
async function uploadSample(supabase, bucket, path, fileName) {
  // Ask first (a HEAD request, no file sent) whether it's already there.
  // Relying only on the upload's "409" broke on a re-run (#391): Storage
  // refuses a file that's already there before reading all of it, and
  // with a photo over ~128 KB the unread rest stayed on the connection,
  // so the next upload on it hung until Storage answered 504. exists()
  // says false when the file isn't there or this landlord can't read it;
  // then we upload as before, and a 409 still counts as "already there".
  const { data: alreadyThere } = await supabase.storage
    .from(bucket)
    .exists(path)
    .catch(() => ({ data: false }));
  if (alreadyThere) {
    console.log(`seed-storage: already there: ${bucket}/${path}`);
    return;
  }

  const bytes = await readFile(
    new URL(`./seed-storage/${fileName}`, import.meta.url),
  );

  // Sent as a Blob, like the app's uploads (supabase-js sends it as a
  // multipart form). Never `upsert: true`: landlords can't replace
  // verification files.
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, new Blob([bytes], { type: "image/jpeg" }));

  // Storage puts its real answer in error.statusCode, not error.status
  // (see AGENTS.md, "Storage errors arrive as HTTP 400").
  if (!error) {
    console.log(`seed-storage: uploaded ${bucket}/${path}`);
  } else if (error.statusCode === "409") {
    console.log(`seed-storage: already there: ${bucket}/${path}`);
  } else {
    fail(
      `couldn't upload ${bucket}/${path} (${error.statusCode}: ${error.message}).`,
    );
  }
}

// ── 1. The seed verifications' files ─────────────────────────────────
// Each landlord uploads their own files: a landlord can only upload into
// their own folder (0009).
const landlord1 = await signInAs(LANDLORD1_EMAIL);
const landlord3 = await signInAs(LANDLORD3_EMAIL);

for (const [email, { supabase }, submissionId] of [
  [LANDLORD1_EMAIL, landlord1, LANDLORD1_SUBMISSION_ID],
  [LANDLORD3_EMAIL, landlord3, LANDLORD3_SUBMISSION_ID],
]) {
  // Read the paths from the row itself (landlords can read their own
  // submissions), so they always match what seed.sql wrote.
  const { data: submission, error: readError } = await supabase
    .from("landlord_verifications")
    .select("id_front_path, id_back_path, selfie_path")
    .eq("id", submissionId)
    .maybeSingle();
  if (readError) {
    fail(`couldn't read ${email}'s seed verification (${readError.message}).`);
  }
  if (!submission) {
    fail(
      `${email} has no seed verification (${submissionId}). Load seed.sql first: npm run db:seed`,
    );
  }

  const verificationPaths = [
    submission.id_front_path,
    submission.id_back_path, // null for a passport, which has no back
    submission.selfie_path,
  ].filter(Boolean);

  for (const path of verificationPaths) {
    // The sample image has the same name as the file at the end of the
    // path, e.g. ".../id-front.jpg" → supabase/seed-storage/id-front.jpg.
    const fileName = path.split("/").pop();
    await uploadSample(supabase, VERIFICATION_BUCKET, path, fileName);
  }
}

// ── 2. Each seed listing's photo ─────────────────────────────────────
const landlord2 = await signInAs(LANDLORD2_EMAIL);

for (const [email, { supabase, userId }] of [
  [LANDLORD1_EMAIL, landlord1],
  [LANDLORD2_EMAIL, landlord2],
]) {
  for (const [listingId, fileName] of SEED_LISTING_PHOTOS[email]) {
    const path = `${userId}/seed/${fileName}`;
    await uploadSample(supabase, LISTING_PHOTOS_BUCKET, path, fileName);

    // The same public URL the app saves for an uploaded photo
    // (ImageUploader), so the listing form treats it like any other photo.
    const {
      data: { publicUrl },
    } = supabase.storage.from(LISTING_PHOTOS_BUCKET).getPublicUrl(path);

    // Landlords can update their own listings (0007), so this goes through
    // RLS too. .select() returns the rows that were updated: none means
    // seed.sql hasn't created the listing yet.
    const { data: updated, error: updateError } = await supabase
      .from("listings")
      .update({ images: [publicUrl], cover_image: publicUrl })
      .eq("id", listingId)
      .select("id");
    if (updateError) {
      fail(
        `couldn't set the photo on ${email}'s seed listing ${listingId} (${updateError.message}).`,
      );
    }
    if (updated.length !== 1) {
      fail(
        `${email}'s seed listing ${listingId} isn't there. Load seed.sql first: npm run db:seed`,
      );
    }
  }
  console.log(
    `seed-storage: set the photos on ${SEED_LISTING_PHOTOS[email].length} of ${email}'s seed listings`,
  );
}

// ── 3. Seed chat attachment for Conversation 1 (#329) ─────────────────
const CHAT_ATTACHMENTS_BUCKET = "chat-attachments";
const SEED_CONVERSATION_1 = "e1b2c3d4-0000-4000-8000-000000000001";
const sampleChatAttachmentPath = `${SEED_CONVERSATION_1}/sample-attachment.jpg`;
await uploadSample(
  landlord1.supabase,
  CHAT_ATTACHMENTS_BUCKET,
  sampleChatAttachmentPath,
  CHAT_ATTACHMENT_FILE,
);
