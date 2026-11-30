/**
 * RLS & trigger tests for public.notifications (S3-06.1 / #119, #121).
 *
 * Checks supabase/migrations/0022_create_notifications.sql:
 * - Reading: users read only their own notifications;
 *   third parties get 0 rows, and anon gets 42501.
 * - Inserting: authenticated and anon users cannot insert directly (42501).
 *   Notifications are created only by security definer database triggers.
 * - Updating: users can update the read flag on their own notifications;
 *   updating title, message, or link is blocked by column grants (42501).
 * - Deleting: users can delete their own notifications.
 * - Triggers:
 *   - on_visit_request_event creates visit_request_new on insert, and
 *     visit_request_declined on status update to declined.
 *   - on_message_event creates message_new for the recipient.
 *
 * Safe on shared DB: temporary listings, visit requests, messages, and created
 * notifications are cleaned up in finally blocks, and seed rows are restored.
 *
 * Run with: npm run test:db
 */

import { beforeAll, describe, expect, it } from "vitest";
import {
  LANDLORD_A_EMAIL,
  RENTER_B_EMAIL,
  RENTER_EMAIL,
  newClient,
  signedInAs,
  type SeedUser,
} from "./db-helpers";

const NOTIFICATIONS_TABLE = "notifications";

const SEED_RENTER_NOTIF_1 = "11b2c3d4-0000-4000-8000-000000000001";
const SEED_LANDLORD_NOTIF_1 = "11b2c3d4-0000-4000-8000-000000000003";

let renterA: SeedUser;
let renterB: SeedUser;
let landlordA: SeedUser;

beforeAll(async () => {
  [renterA, renterB, landlordA] = await Promise.all([
    signedInAs(RENTER_EMAIL),
    signedInAs(RENTER_B_EMAIL),
    signedInAs(LANDLORD_A_EMAIL),
  ]);
});

describe("notifications: reading", () => {
  it("users read only their own notifications", async () => {
    const { data, error } = await renterA.client
      .from(NOTIFICATIONS_TABLE)
      .select("id, user_id");
    expect(error).toBeNull();
    expect(data?.every((r) => r.user_id === renterA.userId)).toBe(true);
    expect(data?.map((r) => r.id)).toContain(SEED_RENTER_NOTIF_1);
    expect(data?.map((r) => r.id)).not.toContain(SEED_LANDLORD_NOTIF_1);
  });

  it("another signed-in user querying someone else's notification receives 0 rows", async () => {
    const { data, error } = await renterB.client
      .from(NOTIFICATIONS_TABLE)
      .select("id")
      .eq("id", SEED_RENTER_NOTIF_1);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("unauthenticated callers (anon) receive Postgres error 42501 on select", async () => {
    const anon = newClient();
    const { error } = await anon.from(NOTIFICATIONS_TABLE).select("id");
    expect(error?.code).toBe("42501");
  });
});

describe("notifications: inserting", () => {
  it("authenticated users cannot directly insert notifications (42501)", async () => {
    const { error } = await renterA.client.from(NOTIFICATIONS_TABLE).insert({
      user_id: renterA.userId,
      type: "message_new",
      title: "Direct Insert Test",
      message: "This should fail with 42501",
    });
    expect(error?.code).toBe("42501");
  });

  it("anon cannot directly insert notifications (42501)", async () => {
    const anon = newClient();
    const { error } = await anon.from(NOTIFICATIONS_TABLE).insert({
      user_id: renterA.userId,
      type: "message_new",
      title: "Direct Insert Test",
      message: "This should fail with 42501",
    });
    expect(error?.code).toBe("42501");
  });
});

describe("notifications: updating", () => {
  it("owning user can update read flag, restored in finally", async () => {
    try {
      const { data, error } = await renterA.client
        .from(NOTIFICATIONS_TABLE)
        .update({ read: true })
        .eq("id", SEED_RENTER_NOTIF_1)
        .select();

      expect(error).toBeNull();
      expect(data).toHaveLength(1);
      expect(data?.[0]?.read).toBe(true);
    } finally {
      // Put the original value back in finally per PM requirement
      await renterA.client
        .from(NOTIFICATIONS_TABLE)
        .update({ read: false })
        .eq("id", SEED_RENTER_NOTIF_1);
    }
  });

  it("owner attempting to update title, message, or link fails with 42501", async () => {
    const { error } = await renterA.client
      .from(NOTIFICATIONS_TABLE)
      .update({ title: "Tampered Title" })
      .eq("id", SEED_RENTER_NOTIF_1);

    expect(error?.code).toBe("42501");
  });

  it("non-owner attempting to update someone else's notification affects 0 rows", async () => {
    const { data, error } = await renterB.client
      .from(NOTIFICATIONS_TABLE)
      .update({ read: true })
      .eq("id", SEED_RENTER_NOTIF_1)
      .select();

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("anon cannot update notifications (42501)", async () => {
    const anon = newClient();
    const { error } = await anon
      .from(NOTIFICATIONS_TABLE)
      .update({ read: true })
      .eq("id", SEED_RENTER_NOTIF_1);

    expect(error?.code).toBe("42501");
  });
});

describe("notifications: deleting", () => {
  it("anon cannot delete notifications (42501)", async () => {
    const anon = newClient();
    const { error } = await anon
      .from(NOTIFICATIONS_TABLE)
      .delete()
      .eq("id", SEED_RENTER_NOTIF_1);

    expect(error?.code).toBe("42501");
  });

  it("non-owner cannot delete someone else's notification (affects 0 rows)", async () => {
    const { data, error } = await renterB.client
      .from(NOTIFICATIONS_TABLE)
      .delete()
      .eq("id", SEED_RENTER_NOTIF_1)
      .select();

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });
});

describe("notifications: event triggers", () => {
  it("visit request events and message events trigger notifications safely", async () => {
    // LandlordA creates a temporary listing
    const { data: listing, error: listErr } = await landlordA.client
      .from("listings")
      .insert({
        landlord_id: landlordA.userId,
        title: "Temp Listing for Notification Trigger Test",
        monthly_rent: 4000,
        address: "789 Trigger Ave",
        contact_info: "0918 765 4321",
      })
      .select("id")
      .single();

    expect(listErr).toBeNull();
    expect(listing?.id).toBeDefined();

    let visitRequestId: string | null = null;
    let landlordNotifId: string | null = null;
    let renterNotifId: string | null = null;
    let messageNotifId: string | null = null;

    try {
      // 1. RenterA requests a visit on a unique date/time
      const testDate = "2028-12-15";
      const { data: vr, error: vrErr } = await renterA.client
        .from("visit_requests")
        .insert({
          listing_id: listing!.id,
          renter_id: renterA.userId,
          landlord_id: landlordA.userId,
          visit_date: testDate,
          start_time: "14:00",
          end_time: "15:00",
          attendees: 1,
        })
        .select("id")
        .single();

      expect(vrErr).toBeNull();
      visitRequestId = vr?.id ?? null;

      // 2. Verify landlordA received a visit_request_new notification
      const { data: landlordNotifs, error: lNotifErr } = await landlordA.client
        .from(NOTIFICATIONS_TABLE)
        .select("id, type, title, message")
        .eq("user_id", landlordA.userId)
        .eq("type", "visit_request_new")
        .ilike("message", `%${testDate}%`);

      expect(lNotifErr).toBeNull();
      expect(landlordNotifs).toHaveLength(1);
      landlordNotifId = landlordNotifs?.[0]?.id ?? null;

      // 3. LandlordA declines the request
      const { error: declineErr } = await landlordA.client
        .from("visit_requests")
        .update({
          status: "declined",
          decline_reason: "Unit undergoing maintenance",
        })
        .eq("id", visitRequestId!);

      expect(declineErr).toBeNull();

      // 4. Verify renterA received a visit_request_declined notification
      const { data: renterNotifs, error: rNotifErr } = await renterA.client
        .from(NOTIFICATIONS_TABLE)
        .select("id, type, title, message")
        .eq("user_id", renterA.userId)
        .eq("type", "visit_request_declined")
        .ilike("message", `%${testDate}%`);

      expect(rNotifErr).toBeNull();
      expect(renterNotifs).toHaveLength(1);
      renterNotifId = renterNotifs?.[0]?.id ?? null;

      // 5. Test message trigger: create conversation & message
      const { error: sendErr } = await renterA.client.rpc(
        "send_first_message",
        {
          p_listing_id: listing!.id,
          p_content: "Hello! Is this still available?",
        },
      );
      expect(sendErr).toBeNull();

      // Verify landlordA received a message_new notification
      const { data: msgNotifs, error: mNotifErr } = await landlordA.client
        .from(NOTIFICATIONS_TABLE)
        .select("id, type, message")
        .eq("user_id", landlordA.userId)
        .eq("type", "message_new")
        .ilike("message", "%Is this still available?%");

      expect(mNotifErr).toBeNull();
      expect(msgNotifs).toHaveLength(1);
      messageNotifId = msgNotifs?.[0]?.id ?? null;
    } finally {
      // Clean up created notifications: verify that user can delete own notification and returns row
      if (landlordNotifId) {
        const { data: delLandlord, error: delLErr } = await landlordA.client
          .from(NOTIFICATIONS_TABLE)
          .delete()
          .eq("id", landlordNotifId)
          .select();
        expect(delLErr).toBeNull();
        expect(delLandlord).toHaveLength(1);
      }
      if (renterNotifId) {
        const { data: delRenter, error: delRErr } = await renterA.client
          .from(NOTIFICATIONS_TABLE)
          .delete()
          .eq("id", renterNotifId)
          .select();
        expect(delRErr).toBeNull();
        expect(delRenter).toHaveLength(1);
      }
      if (messageNotifId) {
        const { data: delMsg, error: delMErr } = await landlordA.client
          .from(NOTIFICATIONS_TABLE)
          .delete()
          .eq("id", messageNotifId)
          .select();
        expect(delMErr).toBeNull();
        expect(delMsg).toHaveLength(1);
      }

      // Delete temporary listing (cascade-deletes visit_requests, conversations, messages)
      if (listing?.id) {
        await landlordA.client.from("listings").delete().eq("id", listing.id);
      }
    }
  });
});
