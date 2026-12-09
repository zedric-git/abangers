"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, Search, ShieldCheck, Users } from "lucide-react";
import type { VerificationStatus } from "@/lib/auth/submit-verification";
import { ADMIN_VERIFICATIONS_PATH } from "@/lib/admin-review-view";
import {
  filterAdminUsers,
  formatJoinedAt,
  type AdminUser,
  type RoleFilter,
} from "@/lib/admin-users";
import { VERIFICATION_BADGE_LABELS } from "@/lib/landlord-status-view";

interface AdminUserManagementViewProps {
  /** Every renter and landlord, newest first, or null if they couldn't be read. */
  users: AdminUser[] | null;
}

// Each verification status's badge colours.
const VERIFICATION_BADGE_CLASSES: Record<VerificationStatus, string> = {
  verified: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  pending: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  rejected: "bg-rose-500/10 text-rose-700 dark:text-rose-400",
  not_verified: "bg-zinc-500/10 text-zinc-600 dark:text-zinc-400",
};

/**
 * The admin's User Management page (#310): every renter and landlord, with
 * where each landlord's verification stands. Read only: there's no way to
 * suspend an account yet. The data comes from src/lib/admin-users.ts.
 *
 * A Client Component only for the search box and the role filter, which
 * filter the list in the browser.
 */
export default function AdminUserManagementView({
  users,
}: AdminUserManagementViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");

  const shown = users ? filterAdminUsers(users, searchQuery, roleFilter) : [];

  return (
    <div className="w-full space-y-6">
      {/* Page Header */}
      <div>
        <div className="flex items-center gap-1.5 text-xs font-medium">
          <span className="text-zinc-400 dark:text-zinc-500">Admin</span>
          <span className="text-zinc-400 dark:text-zinc-500">/</span>
          <span className="font-semibold text-purple-600 dark:text-purple-400">
            User Management
          </span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            User Management
          </h1>
          {users && (
            <span className="inline-flex items-center rounded-full bg-purple-500/10 px-2.5 py-0.5 text-xs font-bold text-purple-600 dark:text-purple-400">
              {users.length} {users.length === 1 ? "user" : "users"}
            </span>
          )}
        </div>
        <p className="mt-1 max-w-xl text-xs text-zinc-500 sm:text-sm dark:text-zinc-400">
          Every renter and landlord who has signed up, newest first, and where
          each landlord&apos;s verification stands.
        </p>
      </div>

      {users === null ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>We couldn&apos;t load the users. Refresh the page to try again.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Search and role filter */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name or email..."
                aria-label="Search users by name or email"
                className="h-10 w-full rounded-xl border border-zinc-200 bg-white pr-4 pl-10 text-sm shadow-2xs focus:border-purple-600 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as RoleFilter)}
              aria-label="Filter by role"
              className="h-10 rounded-xl border border-zinc-200 bg-white px-3.5 text-xs font-medium shadow-2xs focus:border-purple-600 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
            >
              <option value="all">All Roles</option>
              <option value="landlord">Landlords</option>
              <option value="renter">Renters</option>
            </select>
          </div>

          {shown.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-zinc-200 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900">
              <Users className="h-6 w-6 text-zinc-400" />
              <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                {users.length === 0
                  ? "No renters or landlords have signed up yet."
                  : "No users match your search."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-2xs dark:border-zinc-800 dark:bg-zinc-900">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 bg-zinc-50 font-semibold text-zinc-600 uppercase dark:border-zinc-800 dark:bg-zinc-800/50 dark:text-zinc-400">
                  <tr>
                    <th className="px-4 py-3">User & Email</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Verification</th>
                    <th className="px-4 py-3">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {shown.map((user) => (
                    <tr
                      key={user.id}
                      className="hover:bg-zinc-50/50 dark:hover:bg-zinc-800/30"
                    >
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-zinc-900 dark:text-zinc-100">
                          {user.name ?? (
                            <span className="font-medium text-zinc-400 italic">
                              No name yet
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {user.email ?? "No email"}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase ${
                            user.role === "landlord"
                              ? "bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300"
                              : "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                          }`}
                        >
                          {user.role}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <VerificationCell status={user.verification} />
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-zinc-500 dark:text-zinc-400">
                        {formatJoinedAt(user.joinedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * A landlord's verification badge. A pending one links to the
 * Verifications page, where the admin reviews it. Renters don't verify.
 */
function VerificationCell({ status }: { status: VerificationStatus | null }) {
  if (status === null) {
    return <span className="text-zinc-400">—</span>;
  }

  const badge = (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${VERIFICATION_BADGE_CLASSES[status]}`}
    >
      {status === "verified" && <ShieldCheck className="h-3 w-3" />}
      {VERIFICATION_BADGE_LABELS[status]}
    </span>
  );

  return status === "pending" ? (
    <Link
      href={ADMIN_VERIFICATIONS_PATH}
      className="rounded-full hover:underline focus-visible:ring-2 focus-visible:ring-purple-500 focus-visible:outline-none"
    >
      {badge}
    </Link>
  ) : (
    badge
  );
}
