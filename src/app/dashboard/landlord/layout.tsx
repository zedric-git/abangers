import { createClient } from "@/lib/supabase/server";
import {
  countUnreadNotifications,
  loadNotifications,
} from "@/lib/notifications/loader";
import LandlordDashboardShell from "@/components/LandlordDashboardShell";

/**
 * The landlord dashboard layout.
 *
 * The server loads the recent notifications and unread count for the dashboard
 * bell. Notification actions revalidate the layout to keep both current.
 */
export default async function LandlordLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [
    unreadNotificationsCount,
    preview,
    profileResult,
    unreadMessagesResult,
  ] = user
    ? await Promise.all([
        countUnreadNotifications(supabase, user.id),
        loadNotifications(supabase, user.id, 30),
        supabase
          .from("profiles")
          .select("full_name")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("messages")
          .select("id", { count: "exact", head: true })
          .neq("sender_id", user.id)
          .is("read_at", null),
      ])
    : [0, { ok: true, notifications: [] }, { data: null }, { count: 0 }];

  return (
    <LandlordDashboardShell
      userName={profileResult.data?.full_name ?? undefined}
      unreadMessagesCount={unreadMessagesResult.count ?? 0}
      notificationPreview={{
        items: preview.notifications,
        unreadCount: unreadNotificationsCount,
        loadFailed: !preview.ok,
      }}
    >
      {children}
    </LandlordDashboardShell>
  );
}
