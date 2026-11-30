import { createClient } from "@/lib/supabase/server";
import { loadNotifications } from "@/lib/notifications/loader";
import LandlordNotificationsView from "@/components/LandlordNotificationsView";

/**
 * Landlord Notifications Page (S3-06, #120).
 *
 * Loads notifications on the server ordered by created_at desc and passes
 * them to LandlordNotificationsView.
 */
export default async function LandlordNotificationsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { ok, notifications } = user
    ? await loadNotifications(supabase, user.id)
    : { ok: false, notifications: [] };

  return (
    <LandlordNotificationsView
      initialNotifications={notifications}
      loadError={!ok}
    />
  );
}
