import { redirect } from "next/navigation";
import AdminListingManagementView from "@/components/AdminListingManagementView";
import { loadAdminListings } from "@/lib/admin-listings";
import { createClient } from "@/lib/supabase/server";

/**
 * The admin's Listing Management page: every published listing, read only
 * (#310; it showed sample listings before). The proxy only lets admins in
 * (src/lib/auth/route-guard.ts).
 */
export default async function AdminListingsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // The proxy already sends signed-out users home; this is for a session
  // that ends between the two.
  if (!user) {
    redirect("/");
  }

  const result = await loadAdminListings(supabase);

  return (
    <AdminListingManagementView listings={result.ok ? result.listings : null} />
  );
}
