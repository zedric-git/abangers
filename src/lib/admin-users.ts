import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  verificationStatusOf,
  type VerificationStatus,
} from "@/lib/auth/submit-verification";

/**
 * The admin's User Management page (#310): every renter and landlord, and
 * where each landlord's verification stands. It showed made-up accounts
 * before, with Suspend buttons that only changed the screen (#294).
 *
 * READ ONLY. Suspending an account would need new admin policies first
 * (0014 only lets admins read and review verifications), so the page has
 * no actions. Both reads go through RLS as the signed-in admin: any
 * signed-in user can read profiles, and admins can read every
 * landlord_verifications row (0014). No service key.
 */

/** The roles the page lists. Admin accounts aren't shown. */
export type ListedRole = "renter" | "landlord";

/** One row of the page's table. */
export interface AdminUser {
  id: string;
  /** The name on their profile, or null if it's empty. */
  name: string | null;
  email: string | null;
  role: ListedRole;
  /** When they signed up (profiles.created_at). */
  joinedAt: string;
  /** Where their verification stands; null for a renter, who doesn't verify. */
  verification: VerificationStatus | null;
}

export type AdminUsersResult =
  | { ok: true; users: AdminUser[] }
  /** A read failed: the page says so rather than showing an empty list. */
  | { ok: false };

/** The profiles columns this file reads. */
export type AdminUserProfileRow = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "id" | "full_name" | "email" | "role" | "created_at"
>;

/** The landlord_verifications columns this file reads, one row per submission. */
export type AdminUserVerificationRow = Pick<
  Database["public"]["Tables"]["landlord_verifications"]["Row"],
  "landlord_id" | "status"
>;

const LISTED_ROLES: readonly ListedRole[] = ["renter", "landlord"];

function isListedRole(role: string): role is ListedRole {
  return (LISTED_ROLES as readonly string[]).includes(role);
}

/**
 * Puts the two reads together, without any database calls (unit-tested in
 * admin-users.test.ts). Keeps the order the profiles came in (newest
 * first), and leaves out anyone who isn't a renter or a landlord.
 *
 * A landlord's status is verificationStatusOf, the same rule as their own
 * dashboard's badge (src/lib/auth/landlord-status.ts): Verified once any
 * submission is approved, then Pending, then Rejected, else Not verified.
 */
export function buildAdminUsers(
  profiles: AdminUserProfileRow[],
  verifications: AdminUserVerificationRow[],
): AdminUser[] {
  // Each landlord's submission statuses, in any order.
  const statusesByLandlord = new Map<string, string[]>();
  for (const row of verifications) {
    const statuses = statusesByLandlord.get(row.landlord_id) ?? [];
    statuses.push(row.status);
    statusesByLandlord.set(row.landlord_id, statuses);
  }

  const users: AdminUser[] = [];
  for (const profile of profiles) {
    if (!isListedRole(profile.role)) continue;

    users.push({
      id: profile.id,
      name: profile.full_name?.trim() || null,
      email: profile.email?.trim() || null,
      role: profile.role,
      joinedAt: profile.created_at,
      verification:
        profile.role === "landlord"
          ? verificationStatusOf(statusesByLandlord.get(profile.id) ?? [])
          : null,
    });
  }
  return users;
}

/**
 * Loads every renter and landlord, newest first, with each landlord's
 * verification status. Returns ok: false if either read fails, so the page
 * can say so instead of showing a list that looks complete but isn't.
 */
export async function loadAdminUsers(
  supabase: SupabaseClient<Database>,
): Promise<AdminUsersResult> {
  const [profiles, verifications] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, email, role, created_at")
      .in("role", [...LISTED_ROLES])
      .order("created_at", { ascending: false }),
    supabase.from("landlord_verifications").select("landlord_id, status"),
  ]);

  if (profiles.error) {
    console.error("Admin users read error:", profiles.error);
    return { ok: false };
  }
  if (verifications.error) {
    console.error("Admin users verifications read error:", verifications.error);
    return { ok: false };
  }

  return {
    ok: true,
    users: buildAdminUsers(profiles.data, verifications.data),
  };
}

// "Oct 23, 2026", always in Philippine time, so the server and the
// browser write the same date.
const JOINED_AT_FORMAT = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeZone: "Asia/Manila",
});

/** The day they signed up, in Philippine time. */
export function formatJoinedAt(isoDate: string): string {
  const date = new Date(isoDate);
  return Number.isNaN(date.getTime()) ? isoDate : JOINED_AT_FORMAT.format(date);
}

// ── The search box and the role filter ──────────────────────────────

export type RoleFilter = "all" | ListedRole;

/**
 * The users matching the search box (in the name or email, any case) and
 * the role filter, in the same order.
 */
export function filterAdminUsers(
  users: AdminUser[],
  query: string,
  role: RoleFilter,
): AdminUser[] {
  const q = query.trim().toLowerCase();
  return users.filter((user) => {
    if (role !== "all" && user.role !== role) return false;
    if (!q) return true;
    return (
      (user.name ?? "").toLowerCase().includes(q) ||
      (user.email ?? "").toLowerCase().includes(q)
    );
  });
}
