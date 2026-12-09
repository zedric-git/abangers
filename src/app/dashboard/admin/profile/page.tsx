import { redirect } from "next/navigation";
import AdminProfileView, {
  type AdminProfile,
} from "@/components/AdminProfileView";
import { createClient } from "@/lib/supabase/server";

/**
 * The admin's Profile page: the signed-in admin's own name and email, read
 * only (#310; it showed a made-up admin before). The proxy only lets admins
 * in (src/lib/auth/route-guard.ts).
 */
export default async function AdminProfilePage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // The proxy already sends signed-out users home; this is for a session
  // that ends between the two.
  if (!user) {
    redirect("/");
  }

  // Any signed-in user can read profiles (0001), their own included.
  const { data, error } = await supabase
    .from("profiles")
    .select("full_name, email, created_at")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    console.error("Admin profile read error:", error);
  }

  const profile: AdminProfile | null = data
    ? {
        name: data.full_name?.trim() || null,
        // The sign-in email, if the profile has none saved.
        email: data.email?.trim() || user.email || null,
        createdAt: data.created_at,
      }
    : null;

  return <AdminProfileView profile={profile} />;
}
