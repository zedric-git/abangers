"use client";

import { useState } from "react";
import {
  LayoutDashboard,
  ShieldCheck,
  Users,
  Building2,
  User,
  LogOut,
} from "lucide-react";
import DashboardSidebar, { NavItem } from "@/components/DashboardSidebar";
import LogoutConfirmModal from "@/components/LogoutConfirmModal";
import SignedInOnly from "@/components/SignedInOnly";
import { logOut } from "@/lib/auth/log-out";

interface AdminDashboardShellProps {
  /**
   * How many verifications are waiting for review, for the Verifications
   * badge (#309), or null if it couldn't be counted. No badge at 0 or null.
   */
  pendingVerificationCount: number | null;
  userInitials?: string;
  userName?: string;
  children: React.ReactNode;
}

/**
 * The admin dashboard's frame around every admin page: the sidebar and
 * Log Out's dialog. A Client Component for the dialog's state; the layout
 * (src/app/dashboard/admin/layout.tsx) is a Server Component that counts
 * the pending verifications.
 */
export default function AdminDashboardShell({
  pendingVerificationCount,
  userInitials,
  userName,
  children,
}: AdminDashboardShellProps) {
  const [isLogoutOpen, setIsLogoutOpen] = useState(false);

  const adminNavItems: NavItem[] = [
    {
      label: "Dashboard",
      href: "/dashboard/admin",
      icon: LayoutDashboard,
      description:
        "Overview of users, listings, and the verifications waiting for review.",
    },
    {
      label: "Verifications",
      href: "/dashboard/admin/verifications",
      icon: ShieldCheck,
      badge: pendingVerificationCount ? pendingVerificationCount : undefined,
      description:
        "Review landlord verification requests, government IDs, and live selfies.",
    },
    {
      label: "User Management",
      href: "/dashboard/admin/users",
      icon: Users,
      description:
        "See every renter and landlord, and where each landlord's verification stands.",
    },
    {
      label: "Listing Management",
      href: "/dashboard/admin/listings",
      icon: Building2,
      description: "See every published listing and its landlord.",
    },
    // No Notifications page (#310): no notification is for admins yet, so
    // it only showed sample alerts. The Verifications badge above is the
    // one thing waiting for them. Its old URL redirects (next.config.ts).
    {
      label: "Profile",
      href: "/dashboard/admin/profile",
      icon: User,
      description: "Your admin account's name and email.",
      position: "bottom",
    },
    {
      label: "Log Out",
      icon: LogOut,
      onClick: () => setIsLogoutOpen(true),
      isDanger: true,
      position: "bottom",
      description: "Sign out of your account",
    },
  ];

  return (
    <>
      <SignedInOnly />
      <DashboardSidebar
        items={adminNavItems}
        userRoleLabel="Admin workspace"
        workspaceVariant="admin"
        userInitials={userInitials}
        userName={userName}
      >
        <main
          id="workspace-content"
          tabIndex={-1}
          className="bg-background min-h-0 min-w-0 flex-1 overflow-y-auto px-[clamp(18px,3.6vw,53px)] pt-[25px] pb-11 max-[720px]:px-[13px] max-[720px]:pt-5 max-[720px]:pb-8"
        >
          <div className="workspace-enter mx-auto w-full max-w-[1450px]">
            {children}
          </div>
        </main>
      </DashboardSidebar>

      <LogoutConfirmModal
        isOpen={isLogoutOpen}
        onClose={() => setIsLogoutOpen(false)}
        onConfirm={logOut}
      />
    </>
  );
}
