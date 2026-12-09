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

  const [unreadNotificationsCount, preview] = user
    ? await Promise.all([
        countUnreadNotifications(supabase, user.id),
        loadNotifications(supabase, user.id, 30),
      ])
    : [0, { ok: true, notifications: [] }];

  return (
    <LandlordDashboardShell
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
