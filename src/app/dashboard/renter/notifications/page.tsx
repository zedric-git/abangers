import { createClient } from "@/lib/supabase/server";
import { loadNotifications } from "@/lib/notifications/loader";
import RenterNotificationsView from "@/components/RenterNotificationsView";

/**
 * Renter Notifications Page (S3-06, #120).
 *
 * Loads notifications on the server ordered by created_at desc and passes
 * them to RenterNotificationsView.
 */
export default async function RenterNotificationsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { ok, notifications } = user
    ? await loadNotifications(supabase, user.id)
    : { ok: false, notifications: [] };

  return (
    <RenterNotificationsView
      initialNotifications={notifications}
      loadError={!ok}
    />
  );
}
