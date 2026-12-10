import AdminDashboardShell from "@/components/AdminDashboardShell";
import { countPendingVerifications } from "@/lib/auth/review-verification";
import { createClient } from "@/lib/supabase/server";

/**
 * The admin dashboard layout. The proxy only lets admins in
 * (src/lib/auth/route-guard.ts).
 *
 * A Server Component, so the sidebar's Verifications badge is the real
 * number waiting for review (#309). The sidebar and Log Out's dialog are
 * in AdminDashboardShell, a Client Component. A review refreshes this
 * layout (revalidatePath in verifications/actions.ts), so the badge
 * follows.
 */
function initialsOf(name: string | null | undefined): string {
  const trimmed = name?.trim();
  if (!trimmed) return "AD";
  return trimmed
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const [
    pendingVerificationCount,
    {
      data: { user },
    },
  ] = await Promise.all([
    countPendingVerifications(supabase),
    supabase.auth.getUser(),
  ]);

  let adminName: string | null = null;
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .maybeSingle();
    adminName = profile?.full_name ?? null;
  }

  return (
    <AdminDashboardShell
      pendingVerificationCount={pendingVerificationCount}
      userInitials={initialsOf(adminName)}
      userName={adminName ?? undefined}
    >
      {children}
    </AdminDashboardShell>
  );
}
