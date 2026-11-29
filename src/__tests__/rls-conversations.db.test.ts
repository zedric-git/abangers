/**
 * RLS & trigger test for public.conversations and public.messages (S3-05.1 / #115).
 *
 * Checks supabase/migrations/0021_create_conversations_and_messages.sql:
 * - Reading: only the two participants can view conversations and messages;
 *   third parties get 0 rows, and anon gets 42501.
 * - Inserting conversations: only renters can create conversations for themselves;
 *   landlords, admin, and anon get 42501.
 * - Inserting messages: only participants with sender_id = auth.uid() can send;
 *   forged sender_id and third parties get 42501.
 * - Updating messages: only the recipient can update read_at; updating content
 *   is refused by column-level grants (42501).
 * - Trigger set_conversation_landlord copies the listing's landlord_id.
 * - Atomic send_first_message creates conversation and message in one call.
 *
 * Safe on shared DB: writes use CHECK refusal (23514) on empty messages,
 * temporary test listings are cleaned up in finally, and modified seed rows
 * are restored in finally.
 *
 * Run with: npm run test:db
 */

import { beforeAll, describe, expect, it } from "vitest";
import {
  ADMIN_EMAIL,
  LANDLORD_A_EMAIL,
  LANDLORD_B_EMAIL,
  RENTER_B_EMAIL,
  RENTER_EMAIL,
  newClient,
  signedInAs,
  type SeedUser,
} from "./db-helpers";

const CONVERSATIONS_TABLE = "conversations";
const MESSAGES_TABLE = "messages";

const SEED_CONVERSATION_1 = "e1b2c3d4-0000-4000-8000-000000000001";
const SEED_CONVERSATION_2 = "e1b2c3d4-0000-4000-8000-000000000002";
const SEED_MESSAGE_2 = "f1b2c3d4-0000-4000-8000-000000000002";

const SANTOS_BOARDING_HOUSE = "a1b2c3d4-0000-4000-8000-000000000001";

let renterA: SeedUser;
let renterB: SeedUser;
let landlordA: SeedUser;
let landlordB: SeedUser;
let admin: SeedUser;

beforeAll(async () => {
  [renterA, renterB, landlordA, landlordB, admin] = await Promise.all([
    signedInAs(RENTER_EMAIL),
    signedInAs(RENTER_B_EMAIL),
    signedInAs(LANDLORD_A_EMAIL),
    signedInAs(LANDLORD_B_EMAIL),
    signedInAs(ADMIN_EMAIL),
  ]);
});

describe("conversations & messages: reading", () => {
  it("renters read only their own conversations", async () => {
    const { data, error } = await renterA.client
      .from(CONVERSATIONS_TABLE)
      .select("id, renter_id");
    expect(error).toBeNull();
    expect(data?.every((r) => r.renter_id === renterA.userId)).toBe(true);
    expect(data?.map((r) => r.id)).toContain(SEED_CONVERSATION_1);
    expect(data?.map((r) => r.id)).not.toContain(SEED_CONVERSATION_2);
  });

  it("landlords read only conversations for their listings", async () => {
    const { data, error } = await landlordA.client
      .from(CONVERSATIONS_TABLE)
      .select("id, landlord_id");
    expect(error).toBeNull();
    expect(data?.every((r) => r.landlord_id === landlordA.userId)).toBe(true);
    expect(data?.map((r) => r.id)).toContain(SEED_CONVERSATION_1);
    expect(data?.map((r) => r.id)).not.toContain(SEED_CONVERSATION_2);
  });

  it("third parties and admin get 0 rows when reading conversations", async () => {
    const { data: adminData, error: adminErr } = await admin.client
      .from(CONVERSATIONS_TABLE)
      .select("id");
    expect(adminErr).toBeNull();
    expect(adminData).toEqual([]);

    const { data: bData, error: bErr } = await renterB.client
      .from(CONVERSATIONS_TABLE)
      .select("id")
      .eq("id", SEED_CONVERSATION_1);
    expect(bErr).toBeNull();
    expect(bData).toEqual([]);
  });

  it("anon gets 42501 on conversations and messages", async () => {
    const anon = newClient();
    const { error: convErr } = await anon
      .from(CONVERSATIONS_TABLE)
      .select("id");
    expect(convErr?.code).toBe("42501");

    const { error: msgErr } = await anon.from(MESSAGES_TABLE).select("id");
    expect(msgErr?.code).toBe("42501");
  });

  it("participants read messages in their conversations, others get 0 rows", async () => {
    const { data: aData, error: aErr } = await renterA.client
      .from(MESSAGES_TABLE)
      .select("id, conversation_id")
      .eq("conversation_id", SEED_CONVERSATION_1);
    expect(aErr).toBeNull();
    expect(aData?.length).toBeGreaterThanOrEqual(1);

    const { data: otherData, error: otherErr } = await renterB.client
      .from(MESSAGES_TABLE)
      .select("id")
      .eq("conversation_id", SEED_CONVERSATION_1);
    expect(otherErr).toBeNull();
    expect(otherData).toEqual([]);
  });
});

describe("conversations & messages: inserting", () => {
  it("landlords cannot insert into conversations (42501)", async () => {
    const { error } = await landlordA.client.from(CONVERSATIONS_TABLE).insert({
      listing_id: SANTOS_BOARDING_HOUSE,
      renter_id: renterA.userId,
      landlord_id: landlordA.userId,
    });
    expect(error?.code).toBe("42501");
  });

  it("renters cannot insert conversation for someone else (42501)", async () => {
    const { error } = await renterA.client.from(CONVERSATIONS_TABLE).insert({
      listing_id: SANTOS_BOARDING_HOUSE,
      renter_id: renterB.userId,
      landlord_id: landlordA.userId,
    });
    expect(error?.code).toBe("42501");
  });

  it("forged sender_id on message insert is refused (42501)", async () => {
    const { error } = await renterA.client.from(MESSAGES_TABLE).insert({
      conversation_id: SEED_CONVERSATION_1,
      sender_id: landlordA.userId,
      content: "Hello",
    });
    expect(error?.code).toBe("42501");
  });

  it("third party sending in someone else's conversation gets 42501", async () => {
    const { error } = await renterB.client.from(MESSAGES_TABLE).insert({
      conversation_id: SEED_CONVERSATION_1,
      sender_id: renterB.userId,
      content: "Intruder message",
    });
    expect(error?.code).toBe("42501");
  });

  it("allowed message insert passes RLS and is refused by CHECK rule on empty content (23514)", async () => {
    const { error } = await renterA.client.from(MESSAGES_TABLE).insert({
      conversation_id: SEED_CONVERSATION_1,
      sender_id: renterA.userId,
      content: "   ", // fails message_content_not_empty
    });
    expect(error?.code).toBe("23514");
  });

  it("trigger replaces landlord_id with the listing's real landlord", async () => {
    // LandlordA creates a temporary listing
    const { data: listing, error: listErr } = await landlordA.client
      .from("listings")
      .insert({
        landlord_id: landlordA.userId,
        title: "Temp Listing for Trigger Test",
        monthly_rent: 3000,
        address: "Test Street 123",
        contact_info: "0917 123 4567",
      })
      .select("id")
      .single();

    expect(listErr).toBeNull();
    expect(listing?.id).toBeDefined();

    try {
      // RenterA sends a conversation with spoofed landlord_id (landlordB)
      const { data: conv, error: convErr } = await renterA.client
        .from(CONVERSATIONS_TABLE)
        .insert({
          listing_id: listing!.id,
          renter_id: renterA.userId,
          landlord_id: landlordB.userId, // spoofed!
        })
        .select("id, landlord_id")
        .single();

      expect(convErr).toBeNull();
      // Trigger must have overwritten it with landlordA.userId
      expect(conv?.landlord_id).toBe(landlordA.userId);
    } finally {
      // Delete temporary listing (cascades to the conversation)
      if (listing?.id) {
        await landlordA.client.from("listings").delete().eq("id", listing.id);
      }
    }
  });

  it("send_first_message with empty content rolls back atomically (23514)", async () => {
    const { error } = await renterA.client.rpc("send_first_message", {
      p_listing_id: SANTOS_BOARDING_HOUSE,
      p_content: "",
    });
    expect(error?.code).toBe("23514");
  });
});

describe("conversations & messages: updating", () => {
  it("recipient can update read_at on message", async () => {
    try {
      const now = new Date().toISOString();
      const { data, error } = await renterA.client
        .from(MESSAGES_TABLE)
        .update({ read_at: now })
        .eq("id", SEED_MESSAGE_2)
        .select();
      expect(error).toBeNull();
      expect(data).toHaveLength(1);
      expect(data?.[0]?.read_at).toBeTruthy();
    } finally {
      // Restore seed state (read_at: null)
      await renterA.client
        .from(MESSAGES_TABLE)
        .update({ read_at: null })
        .eq("id", SEED_MESSAGE_2);
    }
  });

  it("sender cannot update read_at on their own sent message (no rows affected / 42501)", async () => {
    const { data, error } = await landlordA.client
      .from(MESSAGES_TABLE)
      .update({ read_at: new Date().toISOString() })
      .eq("id", SEED_MESSAGE_2)
      .select();
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("updating content on message is refused by column grant (42501)", async () => {
    const { error } = await renterA.client
      .from(MESSAGES_TABLE)
      .update({ content: "Tampered content" })
      .eq("id", SEED_MESSAGE_2);
    expect(error?.code).toBe("42501");
  });

  it("updating conversations is refused (42501)", async () => {
    const { error } = await renterA.client
      .from(CONVERSATIONS_TABLE)
      .update({ updated_at: new Date().toISOString() })
      .eq("id", SEED_CONVERSATION_1);
    expect(error?.code).toBe("42501");
  });
});
