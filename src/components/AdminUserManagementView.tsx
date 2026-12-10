"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, Search } from "lucide-react";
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

// Plain-text semantic colors matching prototypes/admin/dashboard.css (.status).
const VERIFICATION_STATUS_CLASSES: Record<VerificationStatus, string> = {
  verified: "text-good",
  pending: "text-warn",
  rejected: "text-error-text",
  not_verified: "text-muted-foreground",
};

function initialsOf(name: string | null): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "U";
  return parts
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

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
  const hasFilters = searchQuery.trim() !== "" || roleFilter !== "all";

  return (
    <div className="min-w-0">
      <h1 className="sr-only">User Management</h1>

      {users === null ? (
        <div
          role="alert"
          className="border-divider-strong bg-error-bg text-error-text flex items-start gap-2.5 rounded-sm border px-4 py-3.5 text-sm"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>We couldn&apos;t load the users. Refresh the page to try again.</p>
        </div>
      ) : (
        <section
          aria-label="User accounts"
          className="admin-management border-divider bg-surface overflow-hidden rounded-sm border"
        >
          <div className="flex flex-wrap items-center gap-2.5 px-4 py-3">
            <div className="relative min-w-0 flex-[0_1_340px] max-[460px]:flex-[1_1_100%]">
              <Search
                aria-hidden="true"
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-[11px] size-4 -translate-y-1/2"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name or email"
                aria-label="Search users"
                className="border-divider-strong bg-background text-foreground placeholder:text-muted-foreground focus-visible:outline-ring min-h-9 w-full rounded-sm border py-1.5 pr-2.5 pl-[34px] text-sm focus-visible:outline-2 max-[780px]:min-h-11 max-[460px]:text-base"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as RoleFilter)}
              aria-label="Filter by role"
              className="border-divider-strong bg-background text-foreground focus-visible:outline-ring min-h-9 rounded-sm border px-2.5 py-1.5 text-sm focus-visible:outline-2 max-[780px]:min-h-11 max-[460px]:text-base"
            >
              <option value="all">All roles</option>
              <option value="landlord">Landlords</option>
              <option value="renter">Renters</option>
            </select>

            <span
              role="status"
              className="text-muted-foreground ml-auto text-[0.8125rem] whitespace-nowrap tabular-nums"
            >
              {shown.length.toLocaleString("en-PH")} of{" "}
              {users.length.toLocaleString("en-PH")} users
            </span>
          </div>

          <table role="table" aria-label="User accounts">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col">
                  User
                </th>
                <th role="columnheader" scope="col">
                  Role
                </th>
                <th role="columnheader" scope="col">
                  Verification
                </th>
                <th
                  role="columnheader"
                  scope="col"
                  className="admin-management-value"
                >
                  Joined
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {shown.length === 0 ? (
                <tr role="row" className="admin-management-empty">
                  <td
                    role="cell"
                    colSpan={4}
                    className="px-4 py-[26px] text-center"
                  >
                    <strong className="block font-[680]">
                      {users.length === 0 ? "No users yet" : "No users found"}
                    </strong>
                    <small className="text-muted-foreground mt-1 block text-xs">
                      {users.length === 0
                        ? "Renters and landlords will appear here once they sign up."
                        : "Try a different search or filter."}
                    </small>
                    {hasFilters && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery("");
                          setRoleFilter("all");
                        }}
                        className="border-divider-strong bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring mt-3 inline-flex min-h-9 cursor-pointer items-center justify-center rounded-sm border px-3 text-[0.82rem] font-[710] transition-colors focus-visible:outline-2 max-[780px]:min-h-11"
                      >
                        Clear filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                shown.map((user) => (
                  <tr role="row" key={user.id}>
                    <th
                      scope="row"
                      role="rowheader"
                      className="admin-management-subject font-normal wrap-anywhere"
                    >
                      <div className="flex items-center gap-[9px]">
                        <span
                          aria-hidden="true"
                          className="bg-accent text-accent-foreground inline-grid size-8 shrink-0 place-items-center rounded-sm text-xs font-[740]"
                        >
                          {initialsOf(user.name)}
                        </span>
                        <span className="min-w-0">
                          <strong className="block font-[680]">
                            {user.name ?? (
                              <span className="text-muted-foreground font-medium italic">
                                No name yet
                              </span>
                            )}
                          </strong>
                          <small className="text-muted-foreground mt-0.5 block text-xs">
                            {user.email ?? "No email"}
                          </small>
                        </span>
                      </div>
                    </th>
                    <td role="cell" data-label="Role">
                      {user.role === "landlord" ? "Landlord" : "Renter"}
                    </td>
                    <td role="cell" data-label="Verification">
                      <VerificationCell status={user.verification} />
                    </td>
                    <td
                      role="cell"
                      data-label="Joined"
                      className="admin-management-value text-muted-foreground tabular-nums"
                    >
                      {formatJoinedAt(user.joinedAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

/**
 * A landlord's verification status. A pending one links to the
 * Verifications page, where the admin reviews it. Renters don't verify.
 */
function VerificationCell({ status }: { status: VerificationStatus | null }) {
  if (status === null) {
    return <span className="text-muted-foreground">—</span>;
  }

  const label = (
    <span
      className={`text-[0.79rem] font-[670] whitespace-nowrap ${VERIFICATION_STATUS_CLASSES[status]}`}
    >
      {VERIFICATION_BADGE_LABELS[status]}
    </span>
  );

  return status === "pending" ? (
    <Link
      href={ADMIN_VERIFICATIONS_PATH}
      className="focus-visible:outline-ring rounded-sm hover:underline focus-visible:outline-2"
    >
      {label}
    </Link>
  ) : (
    label
  );
}
