import { redirect } from "next/navigation";
import AdminUserManagementView from "@/components/AdminUserManagementView";
import { loadAdminUsers } from "@/lib/admin-users";
import { createClient } from "@/lib/supabase/server";

/**
 * The admin's User Management page: every renter and landlord, read only
 * (#310; it showed sample accounts before). The proxy only lets admins in
 * (src/lib/auth/route-guard.ts).
 */
export default async function AdminUsersPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // The proxy already sends signed-out users home; this is for a session
  // that ends between the two.
  if (!user) {
    redirect("/");
  }

  const result = await loadAdminUsers(supabase);

  return <AdminUserManagementView users={result.ok ? result.users : null} />;
}
