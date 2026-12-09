import { createClient } from "@/lib/supabase/server";
import { countRenterUnreadMessages } from "@/lib/messages/loader";
import {
  countUnreadNotifications,
  loadNotifications,
} from "@/lib/notifications/loader";
import RenterDashboardShell from "@/components/RenterDashboardShell";

/**
 * The renter dashboard layout.
 *
 * The server loads the recent notifications and unread count for the dashboard
 * bell. Notification actions revalidate the layout to keep both current.
 */
export default async function RenterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [unreadMessagesCount, unreadNotificationsCount, preview] = user
    ? await Promise.all([
        countRenterUnreadMessages(supabase, user.id),
        countUnreadNotifications(supabase, user.id),
        loadNotifications(supabase, user.id, 30),
      ])
    : [0, 0, { ok: true, notifications: [] }];

  return (
    <RenterDashboardShell
      unreadMessagesCount={unreadMessagesCount}
      notificationPreview={{
        items: preview.notifications,
        unreadCount: unreadNotificationsCount,
        loadFailed: !preview.ok,
      }}
    >
      {children}
    </RenterDashboardShell>
  );
}
