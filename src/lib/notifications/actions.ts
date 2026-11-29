"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { notificationIdSchema } from "@/lib/validations/notification";
import type { Database } from "@/types/database";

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

/**
 * Counts unread notifications for a user to display in the sidebar badge (S3-06, #120, #309).
 */
export async function countUnreadNotifications(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<number> {
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("read", false);

  if (error) {
    if (error.code !== "PGRST205") {
      console.error("Error counting unread notifications:", error);
    }
    return 0;
  }

  return count ?? 0;
}
