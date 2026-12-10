"use server";

import { revalidatePath } from "next/cache";
import { loadNotifications } from "./loader";
import { createClient } from "@/lib/supabase/server";
import {
  notificationCursorSchema,
  notificationIdSchema,
} from "@/lib/validations/notification";

/**
 * Marks a single notification as read for the current authenticated user (S3-06, #120).
 */
export async function markNotificationAsReadAction(
  rawId: string,
): Promise<{ ok: boolean; message?: string }> {
  const parsed = notificationIdSchema.safeParse({ id: rawId });
  if (!parsed.success) {
    return { ok: false, message: "Invalid notification ID." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Not signed in." };
  }

  const { error } = await supabase
    .from("notifications")
    .update({ read: true })
    .eq("id", parsed.data.id)
    .eq("user_id", user.id);

  if (error) {
    console.error("Failed to mark notification as read:", error);
    return { ok: false, message: "Could not mark notification as read." };
  }

  revalidatePath("/dashboard/renter/notifications");
  revalidatePath("/dashboard/landlord/notifications");
  revalidatePath("/dashboard/renter", "layout");
  revalidatePath("/dashboard/landlord", "layout");

  return { ok: true };
}

/**
 * Marks all unread notifications as read for the current user (S3-06, #120).
 */
export async function markAllNotificationsAsReadAction(): Promise<{
  ok: boolean;
  message?: string;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Not signed in." };
  }

  const { error } = await supabase
    .from("notifications")
    .update({ read: true })
    .eq("user_id", user.id)
    .eq("read", false);

  if (error) {
    console.error("Failed to mark all notifications as read:", error);
    return { ok: false, message: "Could not mark all notifications as read." };
  }

  revalidatePath("/dashboard/renter/notifications");
  revalidatePath("/dashboard/landlord/notifications");
  revalidatePath("/dashboard/renter", "layout");
  revalidatePath("/dashboard/landlord", "layout");

  return { ok: true };
}

/**
 * Deletes a single notification for the current authenticated user (S3-06, #120).
 */
export async function deleteNotificationAction(
  rawId: string,
): Promise<{ ok: boolean; message?: string }> {
  const parsed = notificationIdSchema.safeParse({ id: rawId });
  if (!parsed.success) {
    return { ok: false, message: "Invalid notification ID." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Not signed in." };
  }

  const { error } = await supabase
    .from("notifications")
    .delete()
    .eq("id", parsed.data.id)
    .eq("user_id", user.id);

  if (error) {
    console.error("Failed to delete notification:", error);
    return { ok: false, message: "Could not delete notification." };
  }

  revalidatePath("/dashboard/renter/notifications");
  revalidatePath("/dashboard/landlord/notifications");
  revalidatePath("/dashboard/renter", "layout");
  revalidatePath("/dashboard/landlord", "layout");

  return { ok: true };
}

/** Fetch one page before the oldest item in the current user's bell. */
export async function loadOlderNotificationsAction(cursor: {
  id: string;
  createdAt: string;
}) {
  const parsed = notificationCursorSchema.safeParse(cursor);
  if (!parsed.success) return { ok: false as const };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false as const };

  const result = await loadNotifications(supabase, user.id, 31, parsed.data);
  if (!result.ok) return { ok: false as const };
  return {
    ok: true as const,
    items: result.notifications.slice(0, 30),
    hasMore: result.notifications.length > 30,
  };
}
