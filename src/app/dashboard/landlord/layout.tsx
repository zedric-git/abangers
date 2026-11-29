import { createClient } from "@/lib/supabase/server";
import { countUnreadNotifications } from "@/lib/notifications/actions";
import LandlordDashboardShell from "@/components/LandlordDashboardShell";

/**
 * The landlord dashboard layout.
 *
 * A Server Component, so the sidebar's Notifications badge reflects the real
 * unread count from the database (#24, #120, #309). The sidebar, mobile drawer,
 * and Log Out confirmation dialog are in LandlordDashboardShell, a Client
 * Component. Reading or deleting notifications revalidates this layout,
 * so the badge updates dynamically.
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

  const unreadNotificationsCount = user
    ? await countUnreadNotifications(supabase, user.id)
    : 0;

  return (
    <LandlordDashboardShell unreadNotificationsCount={unreadNotificationsCount}>
      {children}
    </LandlordDashboardShell>
  );
}
