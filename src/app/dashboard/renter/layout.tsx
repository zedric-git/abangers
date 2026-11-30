import { createClient } from "@/lib/supabase/server";
import { countRenterUnreadMessages } from "@/lib/messages/actions";
import RenterDashboardShell from "@/components/RenterDashboardShell";

/**
 * The renter dashboard layout.
 *
 * A Server Component, so the sidebar's Messages badge reflects the real
 * unread count from the database (#116, #309). The sidebar, mobile drawer,
 * and Log Out confirmation dialog are in RenterDashboardShell, a Client
 * Component. Reading or sending messages revalidates this layout, so the badge
 * updates dynamically.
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

  return (
    <RenterDashboardShell unreadMessagesCount={unreadMessagesCount}>
      {children}
    </RenterDashboardShell>
  );
}
