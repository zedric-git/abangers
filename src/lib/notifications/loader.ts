import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type {
  NotificationCategory,
  NotificationItem,
  NotificationType,
} from "@/types/notifications";

/**
 * Formats a timestamp into a user-friendly relative or short date string.
 */
export function formatRelativeNotificationTime(dateString: string): string {
  const now = Date.now();
  const created = new Date(dateString).getTime();
  const diffMs = Math.max(0, now - created);
  const diffMins = Math.floor(diffMs / (1000 * 60));

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins} min${diffMins === 1 ? "" : "s"} ago`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24)
    return `${diffHours} hour${diffHours === 1 ? "" : "s"} ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} day${diffDays === 1 ? "" : "s"} ago`;

  return new Date(dateString).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "Asia/Manila",
  });
}

function getActionLabel(type: NotificationType): string | undefined {
  switch (type) {
    case "visit_request_new":
      return "Review Request";
    case "visit_request_confirmed":
    case "visit_request_declined":
      return "View Visit";
    case "visit_request_cancelled":
      return "View Requests";
    case "message_new":
      return "Reply to Chat";
    default:
      return undefined;
  }
}

/**
 * Loads notifications for a user from the database ordered by created_at desc (S3-06, #120).
 */
export async function loadNotifications(
  supabase: SupabaseClient<Database>,
  userId: string,
  limit?: number,
  before?: { id: string; createdAt: string },
): Promise<{ ok: boolean; notifications: NotificationItem[] }> {
  try {
    let query = supabase
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
    if (before) {
      query = query.or(
        "created_at.lt." +
          before.createdAt +
          ",and(created_at.eq." +
          before.createdAt +
          ",id.lt." +
          before.id +
          ")",
      );
    }
    const { data, error } = await (limit === undefined
      ? query
      : query.limit(limit));

    if (error) {
      if (error.code !== "PGRST205") {
        console.error("Failed to load notifications:", error);
      }
      return { ok: false, notifications: [] };
    }

    const notifications: NotificationItem[] = (data ?? []).map((row) => {
      const type = row.type as NotificationType;
      const category: NotificationCategory =
        type === "message_new" ? "message" : "visit";

      return {
        id: row.id,
        userId: row.user_id,
        type,
        category,
        title: row.title,
        description: row.message,
        time: formatRelativeNotificationTime(row.created_at),
        unread: !row.read,
        actionUrl: row.link ?? undefined,
        actionLabel: getActionLabel(type),
        createdAt: row.created_at,
      };
    });

    return { ok: true, notifications };
  } catch (err) {
    console.error("Unexpected error in loadNotifications:", err);
    return { ok: false, notifications: [] };
  }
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
