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
    <div className="bg-background flex h-dvh flex-col overflow-hidden font-sans md:flex-row">
      {/* These pages show landlords' ID photos: a signed-out browser
          (e.g. Back after logging out) goes home (#252) */}
      <SignedInOnly />

      <DashboardSidebar items={adminNavItems} userRoleLabel="Admin Dashboard" />

      <main className="custom-scrollbar bg-background flex-1 overflow-y-auto p-4 md:px-6 md:pt-6 md:pb-8">
        <div className="w-full">{children}</div>
      </main>

      <LogoutConfirmModal
        isOpen={isLogoutOpen}
        onClose={() => setIsLogoutOpen(false)}
        onConfirm={logOut}
      />
    </div>
  );
}
