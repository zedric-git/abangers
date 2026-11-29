import { createClient } from "@/lib/supabase/server";
import { countRenterUnreadMessages } from "@/lib/messages/actions";
import { countUnreadNotifications } from "@/lib/notifications/actions";
import RenterDashboardShell from "@/components/RenterDashboardShell";

/**
 * The renter dashboard layout.
 *
 * A Server Component, so the sidebar's Messages and Notifications badges
 * reflect the real unread counts from the database (#22, #24, #116, #120, #309).
 * The sidebar, mobile drawer, and Log Out confirmation dialog are in
 * RenterDashboardShell, a Client Component. Reading messages or notifications
 * revalidates this layout, so the badges update dynamically.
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

  const unreadMessagesCount = user
    ? await countRenterUnreadMessages(supabase, user.id)
    : 0;

  const unreadNotificationsCount = user
    ? await countUnreadNotifications(supabase, user.id)
    : 0;

  return (
    <RenterDashboardShell
      unreadMessagesCount={unreadMessagesCount}
      unreadNotificationsCount={unreadNotificationsCount}
    >
      {children}
    </RenterDashboardShell>
  );
}
