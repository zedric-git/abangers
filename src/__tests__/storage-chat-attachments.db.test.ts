/**
 * Storage policy test for the private chat-attachments bucket (#329) —
 * runs against a real Supabase, signed in as the seed accounts:
 * CI's throwaway one on every PR, and the SHARED project after
 * a database merge or when run by hand.
 *
 * Checks supabase/migrations/0023_create_chat_attachments_bucket_and_columns.sql:
 * - One folder per conversation (<conversation id>/<file>).
 * - Only its two participants (the renter and the landlord) can upload and read.
 * - Only JPEG, PNG, WebP and PDF files are accepted, up to 10 MB.
 * - Nobody can replace or delete a file (no update/delete policies).
 * - A third party (another renter or another landlord) and anonymous visitors
 *   cannot upload or read attachments.
 * - Files are accessed through signed links made with the viewer's own session.
 * - Message rules: storage_path in another conversation folder gives 23514.
 * - Trigger: an attachment-only message generates a notification saying "Name: Sent a photo".
 *
 * SAFE ON SHARED DATA:
 * Like rls-verification-documents.db.test.ts, nothing from the upload tests
 * is ever saved:
 * 1. The allowed file types upload a file 1 byte over 10 MB: a "413"
 *    (payload too large) proves the file type was allowed and RLS let it
 *    through, stopping before anything is saved to the bucket.
 * 2. Blocked users and wrong paths upload a tiny JPEG and expect "403".
 * 3. Disallowed file types expect "415".
 * 4. Reading and signed link checks use the sample attachment uploaded
 *    by supabase/seed-storage.mjs in SEED_CONVERSATION_1.
 * 5. Message and trigger checks use a temporary listing that cascades
 *    all test rows on delete in a finally block, and test notifications
 *    are deleted in finally.
 *
 * Run with: npm run test:db
 */

import { beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  LANDLORD_A_EMAIL,
  LANDLORD_B_EMAIL,
  RENTER_EMAIL,
  RENTER_B_EMAIL,
  newClient,
  signedInAs,
  type SeedUser,
} from "./db-helpers";

const BUCKET = "chat-attachments";
const SEED_CONVERSATION_1 = "e1b2c3d4-0000-4000-8000-000000000001";
const SEED_CONVERSATION_2 = "e1b2c3d4-0000-4000-8000-000000000002";

/** The bucket's size limit: 10 MB = 10 * 1024 * 1024 bytes. */
const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Timeout for streaming 10 MB test payloads. */
const BIG_UPLOAD_TIMEOUT_MS = 60_000;

function tooBigFile(type: string) {
  return new Blob([new Uint8Array(MAX_FILE_BYTES + 1)], { type });
}

function tinyJpeg() {
  return new Blob(["rls test"], { type: "image/jpeg" });
}

async function uploadStatus(
  client: SupabaseClient,
  path: string,
  file: Blob,
  options?: { upsert?: boolean },
): Promise<string | undefined> {
  const { error } = await client.storage
    .from(BUCKET)
    .upload(path, file, options);
  return error ? error.statusCode : "saved";
}

function expectRefused(
  status: string | undefined,
  expected: string,
  path: string,
) {
  expect(
    status,
    `${path} should be refused with ${expected}. If this says "saved", delete that file in the Supabase dashboard (Storage -> ${BUCKET}).`,
  ).toBe(expected);
}

describe("chat-attachments storage upload policies", () => {
  let renterA: SeedUser; // participant in Conversation 1
  let landlordA: SeedUser; // participant in Conversation 1
  let renterB: SeedUser; // third party to Conversation 1
  let landlordB: SeedUser; // third party to Conversation 1

  beforeAll(async () => {
    [renterA, landlordA, renterB, landlordB] = await Promise.all([
      signedInAs(RENTER_EMAIL),
      signedInAs(LANDLORD_A_EMAIL),
      signedInAs(RENTER_B_EMAIL),
      signedInAs(LANDLORD_B_EMAIL),
    ]);
  });

  const ALLOWED_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
  ];

  it.each(ALLOWED_TYPES)(
    "participant A (renter) can upload %s up to 10 MB",
    async (type) => {
      const ext = type === "application/pdf" ? "pdf" : type.split("/")[1];
      const path = `${SEED_CONVERSATION_1}/rls-test/too-big-renter.${ext}`;
      const status = await uploadStatus(renterA.client, path, tooBigFile(type));
      // "413": file type was allowed, RLS allowed, size limit stopped it before saving.
      expectRefused(status, "413", path);
    },
    BIG_UPLOAD_TIMEOUT_MS,
  );

  it.each(ALLOWED_TYPES)(
    "participant B (landlord) can upload %s up to 10 MB",
    async (type) => {
      const ext = type === "application/pdf" ? "pdf" : type.split("/")[1];
      const path = `${SEED_CONVERSATION_1}/rls-test/too-big-landlord.${ext}`;
      const status = await uploadStatus(
        landlordA.client,
        path,
        tooBigFile(type),
      );
      expectRefused(status, "413", path);
    },
    BIG_UPLOAD_TIMEOUT_MS,
  );

  it.each([
    "image/gif",
    "image/svg+xml",
    "text/plain",
    "application/zip",
    "application/octet-stream",
  ])("%s files are rejected with 415", async (type) => {
    const path = `${SEED_CONVERSATION_1}/rls-test/disallowed-file`;
    const status = await uploadStatus(
      renterA.client,
      path,
      new Blob(["test"], { type }),
    );
    expectRefused(status, "415", path);
  });

  it("participants cannot upload outside a folder (bucket root)", async () => {
    const path = "rls-test-root-file.jpg";
    const status = await uploadStatus(renterA.client, path, tinyJpeg());
    expectRefused(status, "403", path);
  });

  it("participant A cannot upload into another conversation (Conversation 2)", async () => {
    const path = `${SEED_CONVERSATION_2}/rls-test/cross-conv.jpg`;
    const status = await uploadStatus(renterA.client, path, tinyJpeg());
    expectRefused(status, "403", path);
  });

  it("participants cannot upload into a non-existent conversation folder", async () => {
    const fakeConvId = "00000000-0000-0000-0000-000000000000";
    const path = `${fakeConvId}/rls-test/not-a-conv.jpg`;
    const status = await uploadStatus(renterA.client, path, tinyJpeg());
    expectRefused(status, "403", path);
  });

  it("third-party renter cannot upload into Conversation 1", async () => {
    const path = `${SEED_CONVERSATION_1}/rls-test/third-party-renter.jpg`;
    const status = await uploadStatus(renterB.client, path, tinyJpeg());
    expectRefused(status, "403", path);
  });

  it("third-party landlord cannot upload into Conversation 1", async () => {
    const path = `${SEED_CONVERSATION_1}/rls-test/third-party-landlord.jpg`;
    const status = await uploadStatus(landlordB.client, path, tinyJpeg());
    expectRefused(status, "403", path);
  });

  it("anonymous visitor cannot upload into any conversation", async () => {
    const path = `${SEED_CONVERSATION_1}/rls-test/anon-upload.jpg`;
    const status = await uploadStatus(newClient(), path, tinyJpeg());
    expectRefused(status, "403", path);
  });
});

/** Whether `path` is in the bucket, as far as `client` can see. */
async function isInBucket(client: SupabaseClient, path: string) {
  const slash = path.lastIndexOf("/");
  const { data, error } = await client.storage
    .from(BUCKET)
    .list(path.slice(0, slash));
  if (error) throw error;
  return data.some((file) => file.name === path.slice(slash + 1));
}

describe("chat-attachments storage read and signed link policies", () => {
  let renterA: SeedUser;
  let landlordA: SeedUser;
  let renterB: SeedUser;
  let landlordB: SeedUser;
  const samplePath = `${SEED_CONVERSATION_1}/sample-attachment.jpg`;

  beforeAll(async () => {
    [renterA, landlordA, renterB, landlordB] = await Promise.all([
      signedInAs(RENTER_EMAIL),
      signedInAs(LANDLORD_A_EMAIL),
      signedInAs(RENTER_B_EMAIL),
      signedInAs(LANDLORD_B_EMAIL),
    ]);

    if (!(await isInBucket(landlordA.client, samplePath))) {
      throw new Error(
        `${samplePath} isn't in the ${BUCKET} bucket. Run: npm run db:seed`,
      );
    }
  });

  it("both participants can create signed links and download files", async () => {
    // Participant A (renter) can create a signed link and fetch it
    const { data: renterSigned, error: renterSignError } =
      await renterA.client.storage
        .from(BUCKET)
        .createSignedUrl(samplePath, 600);
    expect(renterSignError).toBeNull();
    expect(renterSigned?.signedUrl).toBeTruthy();

    const renterFetchRes = await fetch(renterSigned!.signedUrl);
    expect(renterFetchRes.status).toBe(200);

    // Participant B (landlord) can create a signed link and fetch it
    const { data: landlordSigned, error: landlordSignError } =
      await landlordA.client.storage
        .from(BUCKET)
        .createSignedUrl(samplePath, 600);
    expect(landlordSignError).toBeNull();
    expect(landlordSigned?.signedUrl).toBeTruthy();

    const landlordFetchRes = await fetch(landlordSigned!.signedUrl);
    expect(landlordFetchRes.status).toBe(200);
  });

  it("participants cannot replace attachments (upsert gives 403, upload without upsert gives 409)", async () => {
    // Both need an update policy, which this bucket doesn't have ("403").
    const { error: upsertError } = await renterA.client.storage
      .from(BUCKET)
      .upload(samplePath, tinyJpeg(), { upsert: true });
    expect(upsertError?.statusCode).toBe("403");

    const { error: updateError } = await renterA.client.storage
      .from(BUCKET)
      .update(samplePath, tinyJpeg());
    expect(updateError?.statusCode).toBe("403");

    const { error: uploadError } = await renterA.client.storage
      .from(BUCKET)
      .upload(samplePath, tinyJpeg());
    expect(uploadError?.statusCode).toBe("409");
  });

  it("participants cannot remove attachments", async () => {
    try {
      // No delete policy: Storage finds nothing it's allowed to delete, so
      // it removes nothing and returns an empty list (not an error).
      const { data, error } = await renterA.client.storage
        .from(BUCKET)
        .remove([samplePath]);
      expect(error).toBeNull();
      expect(data).toEqual([]);
      expect(await isInBucket(renterA.client, samplePath)).toBe(true);
    } finally {
      if (!(await isInBucket(renterA.client, samplePath))) {
        await renterA.client.storage
          .from(BUCKET)
          .upload(samplePath, tinyJpeg());
      }
    }
  });

  it("third parties and anonymous users cannot list, download, or create signed links for conversation attachments", async () => {
    // Third-party renter gets empty list (RLS hides files)
    const { data: renterFiles } = await renterB.client.storage
      .from(BUCKET)
      .list(SEED_CONVERSATION_1);
    expect(renterFiles).toEqual([]);

    // Third-party landlord gets empty list
    const { data: landlordFiles } = await landlordB.client.storage
      .from(BUCKET)
      .list(SEED_CONVERSATION_1);
    expect(landlordFiles).toEqual([]);

    // Anonymous gets empty list or error
    const { data: anonFiles } = await newClient()
      .storage.from(BUCKET)
      .list(SEED_CONVERSATION_1);
    expect(anonFiles === null || anonFiles?.length === 0).toBe(true);

    // Third parties cannot download
    const { error: renterDownErr } = await renterB.client.storage
      .from(BUCKET)
      .download(samplePath);
    expect(renterDownErr).not.toBeNull();

    const { error: landlordDownErr } = await landlordB.client.storage
      .from(BUCKET)
      .download(samplePath);
    expect(landlordDownErr).not.toBeNull();

    const { error: anonDownErr } = await newClient()
      .storage.from(BUCKET)
      .download(samplePath);
    expect(anonDownErr).not.toBeNull();

    // Third parties and anonymous users cannot create signed links
    const { data: renterSigned, error: renterSignErr } =
      await renterB.client.storage.from(BUCKET).createSignedUrl(samplePath, 60);
    expect(renterSignErr).not.toBeNull();
    expect(renterSigned?.signedUrl).toBeFalsy();

    const { data: landlordSigned, error: landlordSignErr } =
      await landlordB.client.storage
        .from(BUCKET)
        .createSignedUrl(samplePath, 60);
    expect(landlordSignErr).not.toBeNull();
    expect(landlordSigned?.signedUrl).toBeFalsy();

    const { data: anonSigned, error: anonSignErr } = await newClient()
      .storage.from(BUCKET)
      .createSignedUrl(samplePath, 60);
    expect(anonSignErr).not.toBeNull();
    expect(anonSigned?.signedUrl).toBeFalsy();
  });
});

describe("chat-attachments message rules and trigger notifications (0023)", () => {
  let renterA: SeedUser;
  let landlordA: SeedUser;

  beforeAll(async () => {
    [renterA, landlordA] = await Promise.all([
      signedInAs(RENTER_EMAIL),
      signedInAs(LANDLORD_A_EMAIL),
    ]);
  });

  it("a message whose storage_path is in another conversation's folder is refused (23514)", async () => {
    const { error } = await renterA.client.from("messages").insert({
      conversation_id: SEED_CONVERSATION_1,
      sender_id: renterA.userId,
      content: "Hello",
      storage_path: `${SEED_CONVERSATION_2}/cross-folder.jpg`,
      file_name: "cross-folder.jpg",
    });
    expect(error?.code).toBe("23514");
  });

  it('a message with only a photo is saved, and its notification says "Name: Sent a photo"', async () => {
    // 1. Create a temporary listing owned by landlordA
    const { data: listing, error: listErr } = await landlordA.client
      .from("listings")
      .insert({
        landlord_id: landlordA.userId,
        title: "Temp Listing for Photo Message Test",
        monthly_rent: 3500,
        address: "123 Test Street",
        contact_info: "0917 000 0000",
      })
      .select("id")
      .single();

    expect(listErr).toBeNull();
    expect(listing?.id).toBeDefined();

    let initialNotifId: string | null = null;
    let photoNotifId: string | null = null;

    try {
      // 2. RenterA sends first message to create the conversation
      const { error: firstMsgErr } = await renterA.client.rpc(
        "send_first_message",
        {
          p_listing_id: listing!.id,
          p_content: "Initial inquiry",
        },
      );
      expect(firstMsgErr).toBeNull();

      // Find the conversation id
      const { data: convData, error: convErr } = await renterA.client
        .from("conversations")
        .select("id")
        .eq("listing_id", listing!.id)
        .single();
      expect(convErr).toBeNull();
      const conversationId = convData!.id;

      // Track the initial message notification for cleanup in finally
      const { data: initNotifs } = await landlordA.client
        .from("notifications")
        .select("id")
        .eq("user_id", landlordA.userId)
        .eq("type", "message_new")
        .ilike("message", "%Initial inquiry%");
      initialNotifId = initNotifs?.[0]?.id ?? null;

      // 3. Insert a message with ONLY a photo (content is null, storage_path and file_name set)
      const photoPath = `${conversationId}/test-room.jpg`;
      const { data: photoMsg, error: photoMsgErr } = await renterA.client
        .from("messages")
        .insert({
          conversation_id: conversationId,
          sender_id: renterA.userId,
          content: null,
          storage_path: photoPath,
          file_name: "test-room.jpg",
        })
        .select()
        .single();

      expect(photoMsgErr).toBeNull();
      expect(photoMsg?.id).toBeDefined();
      expect(photoMsg?.storage_path).toBe(photoPath);
      expect(photoMsg?.file_name).toBe("test-room.jpg");
      expect(photoMsg?.content).toBeNull();

      // 4. Verify landlordA received a notification saying "Name: Sent a photo"
      const { data: notifs, error: notifErr } = await landlordA.client
        .from("notifications")
        .select("id, type, message")
        .eq("user_id", landlordA.userId)
        .eq("type", "message_new")
        .gte("created_at", photoMsg!.created_at)
        .ilike("message", "%Sent a photo");

      photoNotifId = notifs?.[0]?.id ?? null;
      expect(notifErr).toBeNull();
      expect(notifs).toHaveLength(1);
      expect(notifs?.[0]?.message).toMatch(/: Sent a photo$/);
    } finally {
      // Clean up notifications: check that delete returns the row
      if (photoNotifId) {
        const { data: delPhoto, error: delPErr } = await landlordA.client
          .from("notifications")
          .delete()
          .eq("id", photoNotifId)
          .select();
        expect(delPErr).toBeNull();
        expect(delPhoto).toHaveLength(1);
      }
      if (initialNotifId) {
        const { data: delInit, error: delIErr } = await landlordA.client
          .from("notifications")
          .delete()
          .eq("id", initialNotifId)
          .select();
        expect(delIErr).toBeNull();
        expect(delInit).toHaveLength(1);
      }
      // Clean up listing (cascades to conversation and messages)
      if (listing?.id) {
        await landlordA.client.from("listings").delete().eq("id", listing.id);
      }
    }
  });
});
